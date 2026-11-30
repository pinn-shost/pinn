/* pinn. – Data export (pb_public/datenexport.js)
   ----------------------------------------------------------------------------
   Complete family (or flat share) as a ZIP: all data as JSON + all documents, receipts and images.
   Meant for moving to another NAS, as your own backup or for further processing.

   Loaded by index.html only when needed (Settings → Data → "Export family",
   main admin → Families). Call:  PinnExport.open({ apiFetch, familie?, onClose? })
     apiFetch – fetch with sign-in (as in the set-up wizard)
     familie  – main admin only: preselected family

   The ZIP is built here in the browser – the server only delivers collection by collection and file by file
   (pb_hooks/export.pb.js + pinn-export.js). Files are taken over uncompressed (PDFs and photos
   are already compressed), the JSON data is compressed – where the browser can do it.
   Own texts in German, English, French, Spanish, Italian, Portuguese, Chinese,
   Japanese, Korean, Russian, Dutch, Turkish, Polish and Ukrainian (data-no-i18n / data-no-term).

   Structure of the ZIP:
     pinn-export.json                 description: format, version, family, content, file list
     LIESMICH.txt / README.txt        short explanation
     daten/<sammlung>.json            records per collection (as in PocketBase, without passwords)
     dateien/<sammlung>/<id>/<datei>  documents, receipts, recipe and pinboard images
     export-fehler.txt                only if files could not be read */
(function () {
  'use strict';
  if (window.PinnExport) return;

  var LANGS = ['de', 'en', 'fr', 'es', 'it', 'pt', 'zh', 'ja', 'ko', 'ru', 'nl', 'tr', 'pl', 'uk', 'cs', 'sv', 'da', 'nb', 'fi', 'hu'];
  var T = {};
  T.de = {
    F: 'Familie', FW: 'WG', Fd: 'der Familie', FWd: 'der WG',
    titel: '{F} exportieren',
    intro: 'Alle Daten {Fd} als ZIP-Datei – mit Dokumenten, Belegen und Bildern. Zum Beispiel für den Umzug auf ein anderes NAS oder als eigene Sicherung.',
    lade: 'Inhalt wird ermittelt …', fehler: 'Das hat nicht geklappt.',
    fehlerNetz: 'Keine Verbindung zu pinn. – bitte prüfen, ob du im Heimnetz bzw. im VPN bist.',
    serverFehlt: 'Auf dem Server fehlen noch export.pb.js und pinn-export.js (pb_hooks).',
    familieWaehlen: 'Welche {F}?', inhalt: 'Das kommt ins ZIP', eintraege: '{0} Einträge', dateienN: '{0} Dateien',
    dokumente: 'Dateien gesamt', groesse: 'Größe (ungefähr)',
    nichtDrin: 'Nicht enthalten',
    nichtDrinText: 'Passwörter, PINs, Zugangsdaten zu iCloud, Google und Home Assistant, angemeldete Geräte und Push-Abos. Auf einem anderen NAS meldet ihr euch einfach neu an. Standortverläufe aus Traccar sind ebenfalls nicht dabei.',
    privat: 'Nicht enthalten, weil privat: {0} Kasse(n) ohne dich als Mitglied und {1} „Nur für mich“-Kalender anderer Profile. Einen vollständigen Export – etwa für den Umzug – erstellt der Hauptadmin.',
    voll: 'Vollständiger Export – auch private Kassen und „Nur für mich“-Kalender aller Profile sind enthalten.',
    sicherheit: 'Das ZIP enthält Finanzen, Dokumente und Notfallpässe unverschlüsselt. Bitte sicher aufbewahren und nicht per E-Mail verschicken.',
    gross: 'Das sind etwa {0}. Auf dem Handy kann das länger dauern – am besten am Computer exportieren und pinn. währenddessen geöffnet lassen.',
    starten: 'ZIP erstellen', abbrechen: 'Abbrechen', schliessen: 'Schließen', nochmal: 'Erneut versuchen',
    schrittDaten: 'Daten: {0}', schrittDatei: 'Datei {0} von {1}', packe: 'ZIP wird zusammengestellt …',
    offenLassen: 'Bitte pinn. geöffnet lassen, bis der Export fertig ist.',
    fertig: 'Export fertig ✓', fertigText: '{0} Einträge und {1} Dateien · {2}',
    speichern: 'ZIP speichern', teilen: 'Teilen oder in „Dateien“ sichern',
    speichernTipp: 'iPhone/iPad: „Teilen“ → „In Dateien sichern“. Computer: „ZIP speichern“ legt die Datei in den Download-Ordner.',
    fehlende: '{0} Datei(en) konnten nicht gelesen werden – sie stehen im ZIP in export-fehler.txt.',
    abgebrochen: 'Export abgebrochen.', zuGross: 'Der Export ist größer als 4 GB – das kann ein ZIP ohne Erweiterung nicht aufnehmen.',
    keinAdmin: 'Den Export können nur Admins erstellen.',
    S: {
      familien: '{F}', benutzer: 'Profile', familien_daten: 'Kalender, Listen, Rezepte, Mitglieder & Einstellungen', familien_bereiche: 'Kalender, Listen, Rezepte, Mitglieder & Einstellungen',
      rezept_bilder: 'Rezeptbilder', oeffentliche_rezepte: 'Geteilte Rezepte', aufgaben: 'Aufgaben',
      haushalt_verlauf: 'Haushalt-Verlauf', kassen: 'Kassen, Depots & Verträge', ausgaben: 'Buchungen',
      finanz_dokumente: 'Vertragsdokumente', dokumente: 'Dokumente', pinnwand_bilder: 'Pinnwand-Bilder',
      kalender_eigene: 'Eigene Kalender', kalender_termine: 'Termine', muellkalender: 'Müllkalender',
      ortung: 'Orte & Ortung', zuhause: 'Zuhause', smarthome_zugaenge: 'Smarthome',
      dashboard_hintergruende: 'Dashboard', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'LIESMICH.txt',
    readme: [
      'pinn. – Datenexport',
      '',
      '{F}: {0}',
      'Erstellt: {1} von {2} (pinn. {3})',
      '',
      'Inhalt:',
      '  pinn-export.json  Beschreibung des Exports (Format, Inhalt, Dateiliste)',
      '  daten/            alle Datensätze je Sammlung als JSON (wie in PocketBase)',
      '  dateien/          Dokumente, Belege und Bilder: dateien/<Sammlung>/<Datensatz-ID>/<Datei>',
      '',
      'Nicht enthalten: Passwörter, PINs, Zugangsdaten (iCloud, Google, Home Assistant),',
      'angemeldete Geräte, Push-Abos und Standortverläufe aus Traccar.',
      '',
      'Achtung: Diese Datei enthält Finanzen, Dokumente und Notfallpässe unverschlüsselt.',
      'Bitte sicher aufbewahren.',
    ],
  };
  T.en = {
    F: 'family', FW: 'flatshare', Fd: 'of your family', FWd: 'of your flatshare',
    titel: 'Export {F}',
    intro: 'All data {Fd} as a ZIP file – including documents, receipts and pictures. For example to move to another NAS or as your own backup.',
    lade: 'Checking contents …', fehler: 'That didn\u2019t work.',
    fehlerNetz: 'No connection to pinn. – please check that you are on your home network or VPN.',
    serverFehlt: 'export.pb.js and pinn-export.js (pb_hooks) are still missing on the server.',
    familieWaehlen: 'Which {F}?', inhalt: 'What goes into the ZIP', eintraege: '{0} entries', dateienN: '{0} files',
    dokumente: 'Files in total', groesse: 'Size (approx.)',
    nichtDrin: 'Not included',
    nichtDrinText: 'Passwords, PINs, access data for iCloud, Google and Home Assistant, signed-in devices and push subscriptions. On another NAS you simply sign in again. Location history from Traccar is not included either.',
    privat: 'Not included because private: {0} fund(s) you are not a member of and {1} \u201cJust for me\u201d calendar(s) of other profiles. A complete export – e.g. for moving – is created by the main admin.',
    voll: 'Complete export – private funds and \u201cJust for me\u201d calendars of all profiles are included.',
    sicherheit: 'The ZIP contains finances, documents and emergency cards unencrypted. Please keep it safe and don\u2019t send it by email.',
    gross: 'That is about {0}. On a phone this can take a while – better export on a computer and keep pinn. open meanwhile.',
    starten: 'Create ZIP', abbrechen: 'Cancel', schliessen: 'Close', nochmal: 'Try again',
    schrittDaten: 'Data: {0}', schrittDatei: 'File {0} of {1}', packe: 'Putting the ZIP together …',
    offenLassen: 'Please keep pinn. open until the export is finished.',
    fertig: 'Export finished ✓', fertigText: '{0} entries and {1} files · {2}',
    speichern: 'Save ZIP', teilen: 'Share or save to Files',
    speichernTipp: 'iPhone/iPad: \u201cShare\u201d → \u201cSave to Files\u201d. Computer: \u201cSave ZIP\u201d puts the file in your downloads folder.',
    fehlende: '{0} file(s) could not be read – they are listed in export-fehler.txt inside the ZIP.',
    abgebrochen: 'Export cancelled.', zuGross: 'The export is larger than 4 GB – a plain ZIP cannot hold that.',
    keinAdmin: 'Only admins can create the export.',
    S: {
      familien: '{F}', benutzer: 'Profiles', familien_daten: 'Calendar, lists, recipes, members & settings', familien_bereiche: 'Calendar, lists, recipes, members & settings',
      rezept_bilder: 'Recipe pictures', oeffentliche_rezepte: 'Shared recipes', aufgaben: 'Tasks',
      haushalt_verlauf: 'Household history', kassen: 'Funds, depots & contracts', ausgaben: 'Transactions',
      finanz_dokumente: 'Contract documents', dokumente: 'Documents', pinnwand_bilder: 'Board pictures',
      kalender_eigene: 'Own calendars', kalender_termine: 'Events', muellkalender: 'Waste calendar',
      ortung: 'Places & location', zuhause: 'Home', smarthome_zugaenge: 'Smart home',
      dashboard_hintergruende: 'Dashboard', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'README.txt',
    readme: [
      'pinn. – data export',
      '',
      '{F}: {0}',
      'Created: {1} by {2} (pinn. {3})',
      '',
      'Contents:',
      '  pinn-export.json  description of the export (format, contents, file list)',
      '  daten/            all records per collection as JSON (as stored in PocketBase)',
      '  dateien/          documents, receipts and pictures: dateien/<collection>/<record id>/<file>',
      '',
      'Not included: passwords, PINs, access data (iCloud, Google, Home Assistant),',
      'signed-in devices, push subscriptions and location history from Traccar.',
      '',
      'Caution: this file contains finances, documents and emergency cards unencrypted.',
      'Please keep it safe.',
    ],
  };
  T.fr = {
    F: 'famille', FW: 'colocation', Fd: 'de la famille', FWd: 'de la colocation',
    titel: 'Exporter la {F}',
    intro: 'Toutes les données {Fd} dans un fichier ZIP – avec documents, justificatifs et images. Par exemple pour déménager sur un autre NAS ou comme sauvegarde personnelle.',
    lade: 'Analyse du contenu …', fehler: 'Cela n\u2019a pas fonctionné.',
    fehlerNetz: 'Pas de connexion à pinn. – vérifie que tu es sur le réseau domestique ou le VPN.',
    serverFehlt: 'export.pb.js et pinn-export.js (pb_hooks) manquent encore sur le serveur.',
    familieWaehlen: 'Quelle {F} ?', inhalt: 'Contenu du ZIP', eintraege: '{0} entrées', dateienN: '{0} fichiers',
    dokumente: 'Fichiers au total', groesse: 'Taille (env.)',
    nichtDrin: 'Non inclus',
    nichtDrinText: 'Mots de passe, codes PIN, accès iCloud, Google et Home Assistant, appareils connectés et abonnements push. Sur un autre NAS, il suffit de se reconnecter. L\u2019historique de localisation de Traccar n\u2019est pas inclus non plus.',
    privat: 'Non inclus car privé : {0} caisse(s) dont tu n\u2019es pas membre et {1} calendrier(s) « Pour moi » d\u2019autres profils. Un export complet – p. ex. pour un déménagement – est créé par l\u2019admin principal.',
    voll: 'Export complet – les caisses privées et les calendriers « Pour moi » de tous les profils sont inclus.',
    sicherheit: 'Le ZIP contient finances, documents et fiches d\u2019urgence en clair. Conserve-le en lieu sûr et ne l\u2019envoie pas par e-mail.',
    gross: 'Cela représente environ {0}. Sur un téléphone, cela peut prendre du temps – mieux vaut exporter depuis un ordinateur en laissant pinn. ouvert.',
    starten: 'Créer le ZIP', abbrechen: 'Annuler', schliessen: 'Fermer', nochmal: 'Réessayer',
    schrittDaten: 'Données : {0}', schrittDatei: 'Fichier {0} sur {1}', packe: 'Assemblage du ZIP …',
    offenLassen: 'Laisse pinn. ouvert jusqu\u2019à la fin de l\u2019export.',
    fertig: 'Export terminé ✓', fertigText: '{0} entrées et {1} fichiers · {2}',
    speichern: 'Enregistrer le ZIP', teilen: 'Partager ou enregistrer dans Fichiers',
    speichernTipp: 'iPhone/iPad : « Partager » → « Enregistrer dans Fichiers ». Ordinateur : « Enregistrer le ZIP » place le fichier dans les téléchargements.',
    fehlende: '{0} fichier(s) n\u2019ont pas pu être lus – ils sont listés dans export-fehler.txt dans le ZIP.',
    abgebrochen: 'Export annulé.', zuGross: 'L\u2019export dépasse 4 Go – un ZIP standard ne peut pas le contenir.',
    keinAdmin: 'Seuls les admins peuvent créer l\u2019export.',
    S: {
      familien: '{F}', benutzer: 'Profils', familien_daten: 'Calendrier, listes, recettes, membres et réglages', familien_bereiche: 'Calendrier, listes, recettes, membres et réglages',
      rezept_bilder: 'Images de recettes', oeffentliche_rezepte: 'Recettes partagées', aufgaben: 'Tâches',
      haushalt_verlauf: 'Historique du ménage', kassen: 'Caisses, dépôts et contrats', ausgaben: 'Opérations',
      finanz_dokumente: 'Documents de contrats', dokumente: 'Documents', pinnwand_bilder: 'Images du tableau',
      kalender_eigene: 'Calendriers personnels', kalender_termine: 'Rendez-vous', muellkalender: 'Calendrier des déchets',
      ortung: 'Lieux et localisation', zuhause: 'Domicile', smarthome_zugaenge: 'Maison connectée',
      dashboard_hintergruende: 'Tableau de bord', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'LISEZMOI.txt',
    readme: [
      'pinn. – export des données',
      '',
      '{F} : {0}',
      'Créé le : {1} par {2} (pinn. {3})',
      '',
      'Contenu :',
      '  pinn-export.json  description de l\u2019export (format, contenu, liste des fichiers)',
      '  daten/            tous les enregistrements par collection en JSON (comme dans PocketBase)',
      '  dateien/          documents, justificatifs et images : dateien/<collection>/<ID>/<fichier>',
      '',
      'Non inclus : mots de passe, codes PIN, accès (iCloud, Google, Home Assistant),',
      'appareils connectés, abonnements push et historique de localisation de Traccar.',
      '',
      'Attention : ce fichier contient finances, documents et fiches d\u2019urgence en clair.',
      'Conserve-le en lieu sûr.',
    ],
  };
  T.es = {
    F: 'familia', FW: 'piso compartido', Fd: 'de la familia', FWd: 'del piso compartido',
    titel: 'Exportar {F}',
    intro: 'Todos los datos {Fd} en un archivo ZIP – con documentos, recibos e imágenes. Por ejemplo para mudarse a otro NAS o como copia de seguridad propia.',
    lade: 'Comprobando el contenido …', fehler: 'No ha funcionado.',
    fehlerNetz: 'Sin conexión con pinn. – comprueba que estás en la red de casa o en la VPN.',
    serverFehlt: 'Todavía faltan export.pb.js y pinn-export.js (pb_hooks) en el servidor.',
    familieWaehlen: '¿Qué {F}?', inhalt: 'Esto entra en el ZIP', eintraege: '{0} entradas', dateienN: '{0} archivos',
    dokumente: 'Archivos en total', groesse: 'Tamaño (aprox.)',
    nichtDrin: 'No incluido',
    nichtDrinText: 'Contraseñas, PIN, accesos a iCloud, Google y Home Assistant, dispositivos conectados y suscripciones push. En otro NAS basta con volver a iniciar sesión. El historial de ubicación de Traccar tampoco se incluye.',
    privat: 'No incluido por ser privado: {0} caja(s) de las que no eres miembro y {1} calendario(s) «Solo para mí» de otros perfiles. Una exportación completa – p. ej. para una mudanza – la crea el administrador principal.',
    voll: 'Exportación completa – incluye las cajas privadas y los calendarios «Solo para mí» de todos los perfiles.',
    sicherheit: 'El ZIP contiene finanzas, documentos y fichas de emergencia sin cifrar. Guárdalo en un lugar seguro y no lo envíes por correo.',
    gross: 'Son unos {0}. En el móvil puede tardar – mejor exporta desde un ordenador y deja pinn. abierto mientras tanto.',
    starten: 'Crear ZIP', abbrechen: 'Cancelar', schliessen: 'Cerrar', nochmal: 'Reintentar',
    schrittDaten: 'Datos: {0}', schrittDatei: 'Archivo {0} de {1}', packe: 'Montando el ZIP …',
    offenLassen: 'Deja pinn. abierto hasta que termine la exportación.',
    fertig: 'Exportación lista ✓', fertigText: '{0} entradas y {1} archivos · {2}',
    speichern: 'Guardar ZIP', teilen: 'Compartir o guardar en Archivos',
    speichernTipp: 'iPhone/iPad: «Compartir» → «Guardar en Archivos». Ordenador: «Guardar ZIP» lo deja en la carpeta de descargas.',
    fehlende: 'No se pudieron leer {0} archivo(s) – aparecen en export-fehler.txt dentro del ZIP.',
    abgebrochen: 'Exportación cancelada.', zuGross: 'La exportación supera 4 GB – un ZIP normal no puede contenerla.',
    keinAdmin: 'Solo los administradores pueden crear la exportación.',
    S: {
      familien: '{F}', benutzer: 'Perfiles', familien_daten: 'Calendario, listas, recetas, miembros y ajustes', familien_bereiche: 'Calendario, listas, recetas, miembros y ajustes',
      rezept_bilder: 'Imágenes de recetas', oeffentliche_rezepte: 'Recetas compartidas', aufgaben: 'Tareas',
      haushalt_verlauf: 'Historial del hogar', kassen: 'Cajas, depósitos y contratos', ausgaben: 'Movimientos',
      finanz_dokumente: 'Documentos de contratos', dokumente: 'Documentos', pinnwand_bilder: 'Imágenes del tablón',
      kalender_eigene: 'Calendarios propios', kalender_termine: 'Citas', muellkalender: 'Calendario de basura',
      ortung: 'Lugares y ubicación', zuhause: 'Casa', smarthome_zugaenge: 'Hogar inteligente',
      dashboard_hintergruende: 'Panel', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'LEEME.txt',
    readme: [
      'pinn. – exportación de datos',
      '',
      '{F}: {0}',
      'Creado: {1} por {2} (pinn. {3})',
      '',
      'Contenido:',
      '  pinn-export.json  descripción de la exportación (formato, contenido, lista de archivos)',
      '  daten/            todos los registros por colección en JSON (como en PocketBase)',
      '  dateien/          documentos, recibos e imágenes: dateien/<colección>/<ID>/<archivo>',
      '',
      'No incluido: contraseñas, PIN, accesos (iCloud, Google, Home Assistant),',
      'dispositivos conectados, suscripciones push e historial de ubicación de Traccar.',
      '',
      'Atención: este archivo contiene finanzas, documentos y fichas de emergencia sin cifrar.',
      'Guárdalo en un lugar seguro.',
    ],
  };

  T.it = {
    F: 'famiglia', FW: 'casa condivisa', Fd: 'della famiglia', FWd: 'della casa condivisa',
    titel: 'Esporta {F}',
    intro: 'Tutti i dati {Fd} in un file ZIP, con documenti, ricevute e immagini. Ad esempio per passare a un altro NAS o come backup personale.',
    lade: 'Controllo del contenuto …',
    fehler: 'Non ha funzionato.',
    fehlerNetz: 'Nessuna connessione a pinn.: controlla di essere nella rete di casa o in VPN.',
    serverFehlt: 'Sul server mancano ancora export.pb.js e pinn-export.js (pb_hooks).',
    familieWaehlen: 'Quale {F}?',
    inhalt: 'Cosa entra nello ZIP',
    eintraege: '{0} voci',
    dateienN: '{0} file',
    dokumente: 'File in totale',
    groesse: 'Dimensione (circa)',
    nichtDrin: 'Non incluso',
    nichtDrinText: 'Password, PIN, dati di accesso a iCloud, Google e Home Assistant, dispositivi connessi e iscrizioni push. Su un altro NAS basta accedere di nuovo. Neanche la cronologia delle posizioni di Traccar è inclusa.',
    privat: 'Non incluso perché privato: {0} cassa/e di cui non sei membro e {1} calendario/i «Solo per me» di altri profili. Un’esportazione completa – ad esempio per un trasloco – la crea l’amministratore principale.',
    voll: 'Esportazione completa: sono incluse anche le casse private e i calendari «Solo per me» di tutti i profili.',
    sicherheit: 'Lo ZIP contiene finanze, documenti e schede di emergenza non cifrati. Conservalo in un posto sicuro e non inviarlo per e-mail.',
    gross: 'Sono circa {0}. Sul telefono può richiedere tempo: meglio esportare da un computer lasciando pinn. aperto.',
    starten: 'Crea ZIP',
    abbrechen: 'Annulla',
    schliessen: 'Chiudi',
    nochmal: 'Riprova',
    schrittDaten: 'Dati: {0}',
    schrittDatei: 'File {0} di {1}',
    packe: 'Creazione dello ZIP …',
    offenLassen: 'Lascia pinn. aperto finché l’esportazione non è finita.',
    fertig: 'Esportazione completata ✓',
    fertigText: '{0} voci e {1} file · {2}',
    speichern: 'Salva ZIP',
    teilen: 'Condividi o salva in File',
    speichernTipp: 'iPhone/iPad: «Condividi» → «Salva su File». Computer: «Salva ZIP» mette il file nella cartella dei download.',
    fehlende: 'Non è stato possibile leggere {0} file: sono elencati in export-fehler.txt nello ZIP.',
    abgebrochen: 'Esportazione annullata.',
    zuGross: 'L’esportazione supera i 4 GB: uno ZIP normale non può contenerla.',
    keinAdmin: 'Solo gli amministratori possono creare l’esportazione.',
    S: {
      familien: '{F}',
      benutzer: 'Profili',
      familien_daten: 'Calendario, liste, ricette, membri e impostazioni', familien_bereiche: 'Calendario, liste, ricette, membri e impostazioni',
      rezept_bilder: 'Immagini delle ricette',
      oeffentliche_rezepte: 'Ricette condivise',
      aufgaben: 'Attività',
      haushalt_verlauf: 'Cronologia della casa',
      kassen: 'Casse, depositi e contratti',
      ausgaben: 'Movimenti',
      finanz_dokumente: 'Documenti dei contratti',
      dokumente: 'Documenti',
      pinnwand_bilder: 'Immagini della bacheca',
      kalender_eigene: 'Calendari propri',
      kalender_termine: 'Eventi',
      muellkalender: 'Calendario dei rifiuti',
      ortung: 'Luoghi e posizione',
      zuhause: 'Casa',
      smarthome_zugaenge: 'Smart home',
      dashboard_hintergruende: 'Dashboard',
      apple_zugaenge: 'iCloud',
      google_zugaenge: 'Google',
    },
    liesmich: 'LEGGIMI.txt',
    readme: [
      'pinn. – esportazione dei dati',
      '',
      '{F}: {0}',
      'Creato: {1} da {2} (pinn. {3})',
      '',
      'Contenuto:',
      '  pinn-export.json  descrizione dell’esportazione (formato, contenuto, elenco dei file)',
      '  daten/            tutti i record per raccolta in JSON (come in PocketBase)',
      '  dateien/          documenti, ricevute e immagini: dateien/<raccolta>/<ID>/<file>',
      '',
      'Non incluso: password, PIN, dati di accesso (iCloud, Google, Home Assistant),',
      'dispositivi connessi, iscrizioni push e cronologia delle posizioni di Traccar.',
      '',
      'Attenzione: questo file contiene finanze, documenti e schede di emergenza non cifrati.',
      'Conservalo in un posto sicuro.',
    ],
  };
  T.pt = {
    F: 'família', FW: 'casa compartilhada', Fd: 'da família', FWd: 'da casa compartilhada',
    titel: 'Exportar {F}',
    intro: 'Todos os dados {Fd} em um arquivo ZIP – com documentos, comprovantes e imagens. Por exemplo, para mudar para outro NAS ou como backup próprio.',
    lade: 'Verificando o conteúdo …',
    fehler: 'Não deu certo.',
    fehlerNetz: 'Sem conexão com o pinn. – verifique se você está na rede de casa ou na VPN.',
    serverFehlt: 'Ainda faltam export.pb.js e pinn-export.js (pb_hooks) no servidor.',
    familieWaehlen: 'Qual {F}?',
    inhalt: 'O que entra no ZIP',
    eintraege: '{0} entradas',
    dateienN: '{0} arquivos',
    dokumente: 'Arquivos no total',
    groesse: 'Tamanho (aprox.)',
    nichtDrin: 'Não incluído',
    nichtDrinText: 'Senhas, PINs, dados de acesso ao iCloud, Google e Home Assistant, aparelhos conectados e assinaturas de push. Em outro NAS é só entrar de novo. O histórico de localização do Traccar também não está incluído.',
    privat: 'Não incluído por ser privado: {0} caixa(s) da(s) qual(is) você não é membro e {1} calendário(s) “Só para mim” de outros perfis. Uma exportação completa – por exemplo, para uma mudança – é feita pelo administrador principal.',
    voll: 'Exportação completa – inclui também as caixas privadas e os calendários “Só para mim” de todos os perfis.',
    sicherheit: 'O ZIP contém finanças, documentos e fichas de emergência sem criptografia. Guarde-o em lugar seguro e não o envie por e-mail.',
    gross: 'São cerca de {0}. No celular pode demorar – o melhor é exportar no computador e deixar o pinn. aberto.',
    starten: 'Criar ZIP',
    abbrechen: 'Cancelar',
    schliessen: 'Fechar',
    nochmal: 'Tentar de novo',
    schrittDaten: 'Dados: {0}',
    schrittDatei: 'Arquivo {0} de {1}',
    packe: 'Montando o ZIP …',
    offenLassen: 'Deixe o pinn. aberto até a exportação terminar.',
    fertig: 'Exportação concluída ✓',
    fertigText: '{0} entradas e {1} arquivos · {2}',
    speichern: 'Salvar ZIP',
    teilen: 'Compartilhar ou salvar em Arquivos',
    speichernTipp: 'iPhone/iPad: “Compartilhar” → “Salvar em Arquivos”. Computador: “Salvar ZIP” coloca o arquivo na pasta de downloads.',
    fehlende: '{0} arquivo(s) não puderam ser lidos – eles estão listados em export-fehler.txt dentro do ZIP.',
    abgebrochen: 'Exportação cancelada.',
    zuGross: 'A exportação é maior que 4 GB – um ZIP comum não consegue contê-la.',
    keinAdmin: 'Só administradores podem criar a exportação.',
    S: {
      familien: '{F}',
      benutzer: 'Perfis',
      familien_daten: 'Calendário, listas, receitas, membros e ajustes', familien_bereiche: 'Calendário, listas, receitas, membros e ajustes',
      rezept_bilder: 'Imagens de receitas',
      oeffentliche_rezepte: 'Receitas compartilhadas',
      aufgaben: 'Tarefas',
      haushalt_verlauf: 'Histórico da casa',
      kassen: 'Caixas, carteiras e contratos',
      ausgaben: 'Lançamentos',
      finanz_dokumente: 'Documentos de contratos',
      dokumente: 'Documentos',
      pinnwand_bilder: 'Imagens do mural',
      kalender_eigene: 'Calendários próprios',
      kalender_termine: 'Compromissos',
      muellkalender: 'Calendário do lixo',
      ortung: 'Locais e localização',
      zuhause: 'Casa',
      smarthome_zugaenge: 'Casa inteligente',
      dashboard_hintergruende: 'Painel',
      apple_zugaenge: 'iCloud',
      google_zugaenge: 'Google',
    },
    liesmich: 'LEIAME.txt',
    readme: [
      'pinn. – exportação de dados',
      '',
      '{F}: {0}',
      'Criado: {1} por {2} (pinn. {3})',
      '',
      'Conteúdo:',
      '  pinn-export.json  descrição da exportação (formato, conteúdo, lista de arquivos)',
      '  daten/            todos os registros por coleção em JSON (como no PocketBase)',
      '  dateien/          documentos, comprovantes e imagens: dateien/<coleção>/<ID>/<arquivo>',
      '',
      'Não incluído: senhas, PINs, dados de acesso (iCloud, Google, Home Assistant),',
      'aparelhos conectados, assinaturas de push e histórico de localização do Traccar.',
      '',
      'Atenção: este arquivo contém finanças, documentos e fichas de emergência sem criptografia.',
      'Guarde-o em lugar seguro.',
    ],
  };
  T.zh = {
    F: '家庭', FW: '合租', Fd: '家庭', FWd: '合租',
    titel: '导出{F}',
    intro: '将{Fd}的全部数据导出为一个 ZIP 文件——包含文档、凭证和图片。例如用于迁移到另一台 NAS，或作为你自己的备份。',
    lade: '正在检查内容 …',
    fehler: '没成功。',
    fehlerNetz: '没有连接到 pinn.——请检查你是否在家庭网络或 VPN 中。',
    serverFehlt: '服务器上仍缺少 export.pb.js 和 pinn-export.js（pb_hooks）。',
    familieWaehlen: '哪个{F}？',
    inhalt: 'ZIP 中包含的内容',
    eintraege: '{0} 条记录',
    dateienN: '{0} 个文件',
    dokumente: '文件总数',
    groesse: '大小（约）',
    nichtDrin: '不包含',
    nichtDrinText: '密码、PIN、iCloud、Google 和 Home Assistant 的访问数据、已登录的设备和推送订阅。在另一台 NAS 上重新登录即可。Traccar 的位置历史也不包含在内。',
    privat: '因为属于私人内容而不包含：{0} 个你不是成员的资金池，以及其他个人资料的 {1} 个“仅限我自己”日历。完整导出——例如用于搬迁——由主管理员创建。',
    voll: '完整导出——所有个人资料的私人资金池和“仅限我自己”日历也包含在内。',
    sicherheit: '该 ZIP 以未加密形式包含财务、文档和急救卡。请妥善保管，不要通过电子邮件发送。',
    gross: '大约 {0}。在手机上可能需要较长时间——最好在电脑上导出，并在此期间保持 pinn. 打开。',
    starten: '创建 ZIP',
    abbrechen: '取消',
    schliessen: '关闭',
    nochmal: '重试',
    schrittDaten: '数据：{0}',
    schrittDatei: '第 {0} 个文件，共 {1} 个',
    packe: '正在打包 ZIP …',
    offenLassen: '导出完成前，请保持 pinn. 打开。',
    fertig: '导出完成 ✓',
    fertigText: '{0} 条记录和 {1} 个文件 · {2}',
    speichern: '保存 ZIP',
    teilen: '分享或存储到“文件”',
    speichernTipp: 'iPhone/iPad：“分享”→“存储到文件”。电脑：“保存 ZIP”会把文件放到下载文件夹。',
    fehlende: '有 {0} 个文件无法读取——它们列在 ZIP 内的 export-fehler.txt 中。',
    abgebrochen: '导出已取消。',
    zuGross: '导出内容超过 4 GB——普通 ZIP 无法容纳。',
    keinAdmin: '只有管理员可以创建导出。',
    S: {
      familien: '{F}',
      benutzer: '个人资料',
      familien_daten: '日历、清单、食谱、成员与设置', familien_bereiche: '日历、清单、食谱、成员与设置',
      rezept_bilder: '食谱图片',
      oeffentliche_rezepte: '共享食谱',
      aufgaben: '任务',
      haushalt_verlauf: '家务历史',
      kassen: '资金池、投资账户与合同',
      ausgaben: '账目',
      finanz_dokumente: '合同文档',
      dokumente: '文档',
      pinnwand_bilder: '留言板图片',
      kalender_eigene: '自己的日历',
      kalender_termine: '日程',
      muellkalender: '垃圾回收日历',
      ortung: '地点与定位',
      zuhause: '家',
      smarthome_zugaenge: '智能家居',
      dashboard_hintergruende: '看板',
      apple_zugaenge: 'iCloud',
      google_zugaenge: 'Google',
    },
    liesmich: '说明.txt',
    readme: [
      'pinn. – 数据导出',
      '',
      '{F}：{0}',
      '创建时间：{1}，创建者：{2}（pinn. {3}）',
      '',
      '内容：',
      '  pinn-export.json  导出说明（格式、内容、文件列表）',
      '  daten/            每个集合的所有记录，JSON 格式（与 PocketBase 中一致）',
      '  dateien/          文档、凭证和图片：dateien/<集合>/<记录ID>/<文件>',
      '',
      '不包含：密码、PIN、访问数据（iCloud、Google、Home Assistant），',
      '已登录的设备、推送订阅以及 Traccar 的位置历史。',
      '',
      '注意：此文件以未加密形式包含财务、文档和急救卡。',
      '请妥善保管。',
    ],
  };
  T.ja = {
    F: '家族', FW: 'ルームシェア', Fd: '家族', FWd: 'ルームシェア',
    titel: '{F}をエクスポート',
    intro: '{Fd}のすべてのデータを1つの ZIP ファイルにまとめます。書類、領収書、画像も含みます。別の NAS への引っ越しや、自分用のバックアップなどに。',
    lade: '内容を確認中 …',
    fehler: 'うまくいきませんでした。',
    fehlerNetz: 'pinn. に接続できません。自宅のネットワークまたは VPN につながっているか確認してください。',
    serverFehlt: 'サーバーに export.pb.js と pinn-export.js（pb_hooks）がまだありません。',
    familieWaehlen: 'どの{F}ですか？',
    inhalt: 'ZIP に含まれるもの',
    eintraege: '{0}件',
    dateienN: '{0}ファイル',
    dokumente: 'ファイルの合計',
    groesse: 'サイズ（約）',
    nichtDrin: '含まれないもの',
    nichtDrinText: 'パスワード、PIN、iCloud・Google・Home Assistant のアクセス情報、ログイン中の端末、プッシュ通知の登録。別の NAS では、もう一度サインインするだけです。Traccar の位置履歴も含まれません。',
    privat: 'プライベートなため含まれないもの：あなたがメンバーでない共有の財布 {0} 件と、ほかのプロフィールの「自分だけ」のカレンダー {1} 件。引っ越し用などの完全なエクスポートは、メイン管理者が作成します。',
    voll: '完全なエクスポート – すべてのプロフィールのプライベートな財布と「自分だけ」のカレンダーも含みます。',
    sicherheit: 'この ZIP には家計、書類、緊急カードが暗号化されずに入っています。大切に保管し、メールで送らないでください。',
    gross: '約 {0} です。スマートフォンでは時間がかかることがあります。パソコンでエクスポートし、その間 pinn. を開いたままにするのがおすすめです。',
    starten: 'ZIP を作成',
    abbrechen: 'キャンセル',
    schliessen: '閉じる',
    nochmal: 'もう一度',
    schrittDaten: 'データ：{0}',
    schrittDatei: 'ファイル {0} / {1}',
    packe: 'ZIP をまとめています …',
    offenLassen: 'エクスポートが終わるまで pinn. を開いたままにしてください。',
    fertig: 'エクスポート完了 ✓',
    fertigText: '{0}件と{1}ファイル · {2}',
    speichern: 'ZIP を保存',
    teilen: '共有または「ファイル」に保存',
    speichernTipp: 'iPhone/iPad：「共有」→「ファイルに保存」。パソコン：「ZIP を保存」でダウンロードフォルダに保存されます。',
    fehlende: '{0}個のファイルを読み込めませんでした。ZIP 内の export-fehler.txt に一覧があります。',
    abgebrochen: 'エクスポートをキャンセルしました。',
    zuGross: 'エクスポートが 4 GB を超えています。通常の ZIP には収まりません。',
    keinAdmin: 'エクスポートを作成できるのは管理者だけです。',
    S: {
      familien: '{F}',
      benutzer: 'プロフィール',
      familien_daten: 'カレンダー、リスト、レシピ、メンバー、設定', familien_bereiche: 'カレンダー、リスト、レシピ、メンバー、設定',
      rezept_bilder: 'レシピの画像',
      oeffentliche_rezepte: '共有レシピ',
      aufgaben: 'タスク',
      haushalt_verlauf: '家事の履歴',
      kassen: '財布、証券口座、契約',
      ausgaben: '取引',
      finanz_dokumente: '契約書類',
      dokumente: '書類',
      pinnwand_bilder: '掲示板の画像',
      kalender_eigene: '自分のカレンダー',
      kalender_termine: '予定',
      muellkalender: 'ごみ収集カレンダー',
      ortung: '場所と位置情報',
      zuhause: '住まい',
      smarthome_zugaenge: 'スマートホーム',
      dashboard_hintergruende: 'ダッシュボード',
      apple_zugaenge: 'iCloud',
      google_zugaenge: 'Google',
    },
    liesmich: 'はじめにお読みください.txt',
    readme: [
      'pinn. – データのエクスポート',
      '',
      '{F}：{0}',
      '作成：{1}、作成者：{2}（pinn. {3}）',
      '',
      '内容：',
      '  pinn-export.json  エクスポートの説明（形式、内容、ファイル一覧）',
      '  daten/            コレクションごとの全レコード（JSON、PocketBase と同じ形式）',
      '  dateien/          書類、領収書、画像：dateien/<コレクション>/<レコードID>/<ファイル>',
      '',
      '含まれないもの：パスワード、PIN、アクセス情報（iCloud、Google、Home Assistant）、',
      'ログイン中の端末、プッシュ通知の登録、Traccar の位置履歴。',
      '',
      '注意：このファイルには家計、書類、緊急カードが暗号化されずに入っています。',
      '大切に保管してください。',
    ],
  };
  T.ru = {
    F: 'семья', FW: 'квартира', Fd: 'вашей семьи', FWd: 'вашей квартиры',
    titel: 'Экспорт данных {Fd}',
    intro: 'Все данные {Fd} одним ZIP-файлом – вместе с документами, чеками и изображениями. Например, для переезда на другой NAS или как собственная резервная копия.',
    lade: 'Проверка содержимого …', fehler: 'Не получилось.',
    fehlerNetz: 'Нет связи с pinn. – пожалуйста, проверьте, что вы в домашней сети или в VPN.',
    serverFehlt: 'На сервере ещё нет export.pb.js и pinn-export.js (pb_hooks).',
    familieWaehlen: 'Какая {F}?', inhalt: 'Что попадёт в ZIP', eintraege: 'записей: {0}', dateienN: 'файлов: {0}',
    dokumente: 'Файлов всего', groesse: 'Размер (примерно)',
    nichtDrin: 'Не включено',
    nichtDrinText: 'Пароли, PIN-коды, данные доступа к iCloud, Google и Home Assistant, устройства с выполненным входом и push-подписки. На другом NAS вы просто войдёте снова. История местоположений из Traccar тоже не включена.',
    privat: 'Не включено, так как это личное: касс, в которых вы не участвуете – {0}, календарей «Только для меня» других профилей – {1}. Полный экспорт – например, для переезда – создаёт главный администратор.',
    voll: 'Полный экспорт – личные кассы и календари «Только для меня» всех профилей включены.',
    sicherheit: 'ZIP содержит финансы, документы и экстренные карты в незашифрованном виде. Пожалуйста, храните его надёжно и не отправляйте по email.',
    gross: 'Это примерно {0}. На телефоне это может занять время – лучше экспортировать на компьютере и всё это время держать pinn. открытым.',
    starten: 'Создать ZIP', abbrechen: 'Отмена', schliessen: 'Закрыть', nochmal: 'Попробовать снова',
    schrittDaten: 'Данные: {0}', schrittDatei: 'Файл {0} из {1}', packe: 'Сборка ZIP …',
    offenLassen: 'Пожалуйста, держите pinn. открытым, пока экспорт не завершится.',
    fertig: 'Экспорт завершён ✓', fertigText: 'Записей: {0}, файлов: {1} · {2}',
    speichern: 'Сохранить ZIP', teilen: 'Поделиться или сохранить в «Файлы»',
    speichernTipp: 'iPhone/iPad: «Поделиться» → «Сохранить в «Файлы»». Компьютер: «Сохранить ZIP» помещает файл в папку загрузок.',
    fehlende: 'Не удалось прочитать файлов: {0} – они перечислены в export-fehler.txt внутри ZIP.',
    abgebrochen: 'Экспорт отменён.', zuGross: 'Экспорт больше 4 ГБ – обычный ZIP столько не вмещает.',
    keinAdmin: 'Создавать экспорт могут только администраторы.',
    S: {
      familien: '{F}', benutzer: 'Профили', familien_daten: 'Календарь, списки, рецепты, участники и настройки', familien_bereiche: 'Календарь, списки, рецепты, участники и настройки',
      rezept_bilder: 'Изображения рецептов', oeffentliche_rezepte: 'Общие рецепты', aufgaben: 'Задачи',
      haushalt_verlauf: 'История хозяйства', kassen: 'Кассы, депо и договоры', ausgaben: 'Операции',
      finanz_dokumente: 'Документы договоров', dokumente: 'Документы', pinnwand_bilder: 'Изображения доски',
      kalender_eigene: 'Свои календари', kalender_termine: 'События', muellkalender: 'Календарь вывоза мусора',
      ortung: 'Места и геолокация', zuhause: 'Дом', smarthome_zugaenge: 'Умный дом',
      dashboard_hintergruende: 'Панель', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'README.txt',
    readme: [
      'pinn. – экспорт данных',
      '',
      'Название: {0}',
      'Создан: {1}, автор: {2} (pinn. {3})',
      '',
      'Содержимое:',
      '  pinn-export.json  описание экспорта (формат, содержимое, список файлов)',
      '  daten/            все записи по коллекциям в JSON (как хранятся в PocketBase)',
      '  dateien/          документы, чеки и изображения: dateien/<коллекция>/<ID записи>/<файл>',
      '',
      'Не включено: пароли, PIN-коды, данные доступа (iCloud, Google, Home Assistant),',
      'устройства с выполненным входом, push-подписки и история местоположений из Traccar.',
      '',
      'Внимание: этот файл содержит финансы, документы и экстренные карты без шифрования.',
      'Пожалуйста, храните его надёжно.',
    ],
  };
  T.ko = {
    F: '가족', FW: '셰어하우스', Fd: '가족', FWd: '셰어하우스',
    titel: '{F} 내보내기',
    intro: '{Fd}의 모든 데이터를 ZIP 파일 하나로 – 문서, 영수증, 사진까지 포함해요. 다른 NAS로 옮기거나 개인 백업용으로 쓸 수 있어요.',
    lade: '내용 확인 중 …',
    fehler: '잘 되지 않았어요.',
    fehlerNetz: 'pinn.에 연결할 수 없어요. 집 네트워크나 VPN에 연결되어 있는지 확인하세요.',
    serverFehlt: '서버에 export.pb.js와 pinn-export.js(pb_hooks)가 아직 없어요.',
    familieWaehlen: '어떤 {F}인가요?',
    inhalt: 'ZIP에 들어가는 것',
    eintraege: '항목 {0}개',
    dateienN: '파일 {0}개',
    dokumente: '전체 파일',
    groesse: '크기(약)',
    nichtDrin: '포함되지 않는 것',
    nichtDrinText: '비밀번호, PIN, iCloud·Google·Home Assistant 접속 정보, 로그인된 기기, 푸시 구독. 다른 NAS에서는 다시 로그인하면 돼요. Traccar 위치 기록도 포함되지 않아요.',
    privat: '개인 정보라 포함되지 않음: 내가 멤버가 아닌 자금 {0}개와 다른 프로필의 “나만 보기” 캘린더 {1}개. 이사용 등 전체 내보내기는 메인 관리자가 만들어요.',
    voll: '전체 내보내기 – 모든 프로필의 개인 자금과 “나만 보기” 캘린더도 포함돼요.',
    sicherheit: '이 ZIP에는 재정, 문서, 응급 카드가 암호화되지 않은 상태로 들어 있어요. 안전하게 보관하고 이메일로 보내지 마세요.',
    gross: '약 {0}이에요. 휴대폰에서는 시간이 걸릴 수 있어요 – 컴퓨터에서 내보내고 그동안 pinn.을 열어 두는 게 좋아요.',
    starten: 'ZIP 만들기',
    abbrechen: '취소',
    schliessen: '닫기',
    nochmal: '다시 시도',
    schrittDaten: '데이터: {0}',
    schrittDatei: '파일 {1}개 중 {0}번째',
    packe: 'ZIP으로 묶는 중 …',
    offenLassen: '내보내기가 끝날 때까지 pinn.을 열어 두세요.',
    fertig: '내보내기 완료 ✓',
    fertigText: '항목 {0}개, 파일 {1}개 · {2}',
    speichern: 'ZIP 저장',
    teilen: '공유 또는 “파일”에 저장',
    speichernTipp: 'iPhone/iPad: “공유” → “파일에 저장”. 컴퓨터: “ZIP 저장”을 누르면 다운로드 폴더에 저장돼요.',
    fehlende: '파일 {0}개를 읽을 수 없었어요 – ZIP 안의 export-fehler.txt에 목록이 있어요.',
    abgebrochen: '내보내기가 취소됐어요.',
    zuGross: '내보내기가 4 GB보다 커요 – 일반 ZIP에는 담을 수 없어요.',
    keinAdmin: '관리자만 내보내기를 만들 수 있어요.',
    S: {
      familien: '{F}',
      benutzer: '프로필',
      familien_daten: '캘린더, 목록, 레시피, 구성원, 설정', familien_bereiche: '캘린더, 목록, 레시피, 구성원, 설정',
      rezept_bilder: '레시피 사진',
      oeffentliche_rezepte: '공유 레시피',
      aufgaben: '할 일',
      haushalt_verlauf: '집안일 기록',
      kassen: '자금, 증권 계좌, 계약',
      ausgaben: '거래 내역',
      finanz_dokumente: '계약 문서',
      dokumente: '문서',
      pinnwand_bilder: '게시판 사진',
      kalender_eigene: '내 캘린더',
      kalender_termine: '일정',
      muellkalender: '쓰레기 수거 캘린더',
      ortung: '장소와 위치',
      zuhause: '우리 집',
      smarthome_zugaenge: '스마트홈',
      dashboard_hintergruende: '대시보드',
      apple_zugaenge: 'iCloud',
      google_zugaenge: 'Google',
    },
    liesmich: '읽어보세요.txt',
    readme: [
      'pinn. – 데이터 내보내기',
      '',
      '{F}: {0}',
      '생성: {1}, 만든 사람: {2} (pinn. {3})',
      '',
      '내용:',
      '  pinn-export.json  내보내기 설명(형식, 내용, 파일 목록)',
      '  daten/            컬렉션별 모든 레코드(JSON, PocketBase에 저장된 그대로)',
      '  dateien/          문서, 영수증, 사진: dateien/<컬렉션>/<레코드 ID>/<파일>',
      '',
      '포함되지 않음: 비밀번호, PIN, 접속 정보(iCloud, Google, Home Assistant),',
      '로그인된 기기, 푸시 구독, Traccar 위치 기록.',
      '',
      '주의: 이 파일에는 재정, 문서, 응급 카드가 암호화되지 않은 상태로 들어 있어요.',
      '안전하게 보관하세요.',
    ],
  };
  // Dutch (since 1.123.11, enabled in the app since 1.123.12)
  T.nl = {
    F: 'gezin', FW: 'woongroep', Fd: 'van je gezin', FWd: 'van je woongroep',
    titel: 'Gegevens {Fd} exporteren',
    intro: 'Alle gegevens {Fd} als ZIP-bestand – inclusief documenten, bonnetjes en afbeeldingen. Bijvoorbeeld voor de verhuizing naar een andere NAS of als eigen back-up.',
    lade: 'Inhoud controleren …', fehler: 'Dat is niet gelukt.',
    fehlerNetz: 'Geen verbinding met pinn. – controleer of je op je thuisnetwerk of via de VPN verbonden bent.',
    serverFehlt: 'Op de server ontbreken nog export.pb.js en pinn-export.js (pb_hooks).',
    familieWaehlen: 'Kies een {F}', inhalt: 'Dit komt in de ZIP', eintraege: '{0} items', dateienN: '{0} bestanden',
    dokumente: 'Bestanden in totaal', groesse: 'Grootte (ongeveer)',
    nichtDrin: 'Niet inbegrepen',
    nichtDrinText: 'Wachtwoorden, pincodes, toegangsgegevens voor iCloud, Google en Home Assistant, ingelogde apparaten en pushabonnementen. Op een andere NAS log je gewoon opnieuw in. De locatiegeschiedenis uit Traccar is ook niet inbegrepen.',
    privat: 'Niet inbegrepen omdat privé: {0} kas(sen) waarvan je geen lid bent en {1} agenda(’s) “Alleen voor mij” van andere profielen. Een volledige export – bijv. voor een verhuizing – maakt de hoofdbeheerder.',
    voll: 'Volledige export – privékassen en agenda’s “Alleen voor mij” van alle profielen zijn inbegrepen.',
    sicherheit: 'De ZIP bevat financiën, documenten en noodpassen onversleuteld. Bewaar hem veilig en verstuur hem niet per e-mail.',
    gross: 'Dat is ongeveer {0}. Op een telefoon kan dit even duren – exporteer liever op een computer en laat pinn. ondertussen open staan.',
    starten: 'ZIP maken', abbrechen: 'Annuleren', schliessen: 'Sluiten', nochmal: 'Opnieuw proberen',
    schrittDaten: 'Gegevens: {0}', schrittDatei: 'Bestand {0} van {1}', packe: 'ZIP samenstellen …',
    offenLassen: 'Laat pinn. open staan tot de export klaar is.',
    fertig: 'Export klaar ✓', fertigText: '{0} items en {1} bestanden · {2}',
    speichern: 'ZIP opslaan', teilen: 'Delen of opslaan in Bestanden',
    speichernTipp: 'iPhone/iPad: “Deel” → “Bewaar in Bestanden”. Computer: “ZIP opslaan” zet het bestand in je downloadmap.',
    fehlende: '{0} bestand(en) konden niet worden gelezen – ze staan vermeld in export-fehler.txt in de ZIP.',
    abgebrochen: 'Export geannuleerd.', zuGross: 'De export is groter dan 4 GB – een gewone ZIP kan dat niet bevatten.',
    keinAdmin: 'Alleen beheerders kunnen de export maken.',
    S: {
      familien: '{F}', benutzer: 'Profielen', familien_daten: 'Agenda, lijsten, recepten, leden & instellingen', familien_bereiche: 'Agenda, lijsten, recepten, leden & instellingen',
      rezept_bilder: 'Receptafbeeldingen', oeffentliche_rezepte: 'Gedeelde recepten', aufgaben: 'Taken',
      haushalt_verlauf: 'Huishoudgeschiedenis', kassen: 'Kassen, depots & contracten', ausgaben: 'Boekingen',
      finanz_dokumente: 'Contractdocumenten', dokumente: 'Documenten', pinnwand_bilder: 'Prikbordafbeeldingen',
      kalender_eigene: 'Eigen agenda’s', kalender_termine: 'Afspraken', muellkalender: 'Afvalkalender',
      ortung: 'Plaatsen & locatie', zuhause: 'Thuis', smarthome_zugaenge: 'Smart home',
      dashboard_hintergruende: 'Dashboard', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'README.txt',
    readme: [
      'pinn. – gegevensexport',
      '',
      '{F}: {0}',
      'Gemaakt: {1} door {2} (pinn. {3})',
      '',
      'Inhoud:',
      '  pinn-export.json  beschrijving van de export (indeling, inhoud, bestandslijst)',
      '  daten/            alle records per collectie als JSON (zoals opgeslagen in PocketBase)',
      '  dateien/          documenten, bonnetjes en afbeeldingen: dateien/<collectie>/<record-ID>/<bestand>',
      '',
      'Niet inbegrepen: wachtwoorden, pincodes, toegangsgegevens (iCloud, Google, Home Assistant),',
      'ingelogde apparaten, pushabonnementen en de locatiegeschiedenis uit Traccar.',
      '',
      'Let op: dit bestand bevat financiën, documenten en noodpassen onversleuteld.',
      'Bewaar het veilig.',
    ],
  };

  // Turkish (since 1.130.12, enabled in the app since 1.131.0)
  T.tr = {
    F: "aile", FW: "ortak ev", Fd: "ailenin", FWd: "ortak evin",
    titel: "Dışa aktar: {F}",
    intro: "ZIP dosyası olarak {Fd} tüm verileri – belgeler, fişler ve resimler dahil. Örneğin başka bir NAS'a taşınmak veya kendi yedeğin için.",
    lade: "İçerik kontrol ediliyor …", fehler: "Olmadı.",
    fehlerNetz: "pinn. ile bağlantı yok – lütfen ev ağında veya VPN'de olduğundan emin ol.",
    serverFehlt: "export.pb.js ve pinn-export.js (pb_hooks) sunucuda hâlâ eksik.",
    familieWaehlen: "Hangi {F}?", inhalt: "ZIP'in içinde neler var", eintraege: "{0} kayıt", dateienN: "{0} dosya",
    dokumente: "Toplam dosya", groesse: "Boyut (yaklaşık)",
    nichtDrin: "Dahil değil",
    nichtDrinText: "Şifreler, PIN'ler, iCloud, Google ve Home Assistant erişim bilgileri, oturum açmış cihazlar ve anlık bildirim abonelikleri. Başka bir NAS'ta yalnızca yeniden giriş yaparsın. Traccar'daki konum geçmişi de dahil değildir.",
    privat: "Özel olduğu için dahil değil: üyesi olmadığın {0} kasa ve diğer profillere ait {1} “Yalnızca ben” takvimi. Taşınma gibi durumlar için tam dışa aktarımı ana yönetici oluşturur.",
    voll: "Tam dışa aktarım – özel kasalar ve tüm profillerin “Yalnızca ben” takvimleri dahildir.",
    sicherheit: "ZIP; finans bilgilerini, belgeleri ve acil durum kartlarını şifrelenmemiş olarak içerir. Lütfen güvenli sakla ve e-postayla gönderme.",
    gross: "Bu yaklaşık {0} eder. Telefonda bu biraz sürebilir – dışa aktarımı tercihen bilgisayarda yap ve pinn. bu sırada açık kalsın.",
    starten: "ZIP oluştur", abbrechen: "İptal", schliessen: "Kapat", nochmal: "Tekrar dene",
    schrittDaten: "Veriler: {0}", schrittDatei: "Dosya {0} / {1}", packe: "ZIP hazırlanıyor …",
    offenLassen: "Lütfen dışa aktarım bitene kadar pinn. açık kalsın.",
    fertig: "Dışa aktarım tamamlandı ✓", fertigText: "{0} kayıt ve {1} dosya · {2}",
    speichern: "ZIP'i kaydet", teilen: "Paylaş veya Dosyalar'a kaydet",
    speichernTipp: "iPhone/iPad: “Paylaş” → “Dosyalar'a Kaydet”. Bilgisayar: “ZIP'i kaydet” dosyayı indirilenler klasörüne koyar.",
    fehlende: "{0} dosya okunamadı – bunlar ZIP içindeki export-fehler.txt dosyasında listelenir.",
    abgebrochen: "Dışa aktarım iptal edildi.", zuGross: "Dışa aktarım 4 GB'tan büyük – düz bir ZIP bunu taşıyamaz.",
    keinAdmin: "Dışa aktarımı yalnızca yöneticiler oluşturabilir.",
    S: {
      familien: "{F}", benutzer: "Profiller", familien_daten: "Takvim, listeler, tarifler, üyeler ve ayarlar", familien_bereiche: "Takvim, listeler, tarifler, üyeler ve ayarlar",
      rezept_bilder: "Tarif resimleri", oeffentliche_rezepte: "Paylaşılan tarifler", aufgaben: "Görevler",
      haushalt_verlauf: "Ev işi geçmişi", kassen: "Kasalar, portföyler ve sözleşmeler", ausgaben: "İşlemler",
      finanz_dokumente: "Sözleşme belgeleri", dokumente: "Belgeler", pinnwand_bilder: "Pano resimleri",
      kalender_eigene: "Kendi takvimleri", kalender_termine: "Etkinlikler", muellkalender: "Atık takvimi",
      ortung: "Yerler ve konum", zuhause: "Ev", smarthome_zugaenge: "Akıllı ev",
      dashboard_hintergruende: "Gösterge paneli", apple_zugaenge: "iCloud", google_zugaenge: "Google",
    },
    liesmich: "README.txt",
    readme: [
      "pinn. – veri dışa aktarımı",
      "",
      "{F}: {0}",
      "Oluşturulma: {1}, oluşturan: {2} (pinn. {3})",
      "",
      "İçerik:",
      "  pinn-export.json  dışa aktarımın açıklaması (biçim, içerik, dosya listesi)",
      "  daten/            her koleksiyon için tüm kayıtlar JSON olarak (PocketBase'de saklandığı gibi)",
      "  dateien/          belgeler, fişler ve resimler: dateien/<koleksiyon>/<kayıt kimliği>/<dosya>",
      "",
      "Dahil değil: şifreler, PIN'ler, erişim bilgileri (iCloud, Google, Home Assistant),",
      "oturum açmış cihazlar, anlık bildirim abonelikleri ve Traccar'daki konum geçmişi.",
      "",
      "Dikkat: bu dosya finans bilgilerini, belgeleri ve acil durum kartlarını şifrelenmemiş olarak içerir.",
      "Lütfen güvenli sakla.",
    ],
  };

  // Polish (since 1.132.17, enabled in the app since 1.133.0)
  T.pl = {
    F: "rodzina", FW: "wspólne mieszkanie", Fd: "rodziny", FWd: "wspólnego mieszkania",
    titel: "Eksport: {F}",
    intro: "Wszystkie dane {Fd} jako plik ZIP – razem z dokumentami, paragonami i obrazami. Na przykład do przeniesienia na inny NAS albo jako własna kopia zapasowa.",
    lade: "Sprawdzanie zawartości …", fehler: "Nie udało się.",
    fehlerNetz: "Brak połączenia z pinn. – upewnij się, że jesteś w sieci domowej lub przez VPN.",
    serverFehlt: "Na serwerze nadal brakuje plików export.pb.js i pinn-export.js (pb_hooks).",
    familieWaehlen: "Wybierz z listy ({F})", inhalt: "Co trafi do pliku ZIP", eintraege: "Wpisy: {0}", dateienN: "Pliki: {0}",
    dokumente: "Pliki łącznie", groesse: "Rozmiar (ok.)",
    nichtDrin: "Nie uwzględniono",
    nichtDrinText: "Hasła, kody PIN, dane dostępowe do iCloud, Google i Home Assistant, zalogowane urządzenia i subskrypcje powiadomień push. Na innym NAS-ie po prostu zalogujesz się ponownie. Historia lokalizacji z Traccar również nie jest uwzględniona.",
    privat: "Nie uwzględniono, bo prywatne: kasy, do których nie należysz (liczba: {0}), oraz kalendarze „Tylko dla mnie” innych profili (liczba: {1}). Pełny eksport – np. na potrzeby przeprowadzki – tworzy główny administrator.",
    voll: "Pełny eksport – wraz z prywatnymi kasami i kalendarzami „Tylko dla mnie” wszystkich profili.",
    sicherheit: "Plik ZIP zawiera finanse, dokumenty i karty awaryjne bez szyfrowania. Przechowuj go bezpiecznie i nie wysyłaj e-mailem.",
    gross: "To ok. {0}. Na telefonie może to chwilę potrwać – lepiej wyeksportować na komputerze i zostawić pinn. otwarty.",
    starten: "Utwórz ZIP", abbrechen: "Anuluj", schliessen: "Zamknij", nochmal: "Spróbuj ponownie",
    schrittDaten: "Dane: {0}", schrittDatei: "Plik {0} z {1}", packe: "Przygotowywanie pliku ZIP …",
    offenLassen: "Zostaw pinn. otwarty, dopóki eksport się nie zakończy.",
    fertig: "Eksport zakończony ✓", fertigText: "Wpisy: {0} · pliki: {1} · {2}",
    speichern: "Zapisz ZIP", teilen: "Udostępnij lub zapisz w Plikach",
    speichernTipp: "iPhone/iPad: „Udostępnij” → „Zachowaj w Plikach”. Komputer: „Zapisz ZIP” umieszcza plik w folderze pobranych.",
    fehlende: "Nie udało się odczytać plików (liczba: {0}) – są wymienione w pliku export-fehler.txt wewnątrz ZIP-a.",
    abgebrochen: "Eksport anulowany.", zuGross: "Eksport jest większy niż 4 GB – zwykły plik ZIP tego nie pomieści.",
    keinAdmin: "Eksport mogą tworzyć tylko administratorzy.",
    S: {
      familien: "{F}", benutzer: "Profile", familien_daten: "Kalendarz, listy, przepisy, członkowie i ustawienia", familien_bereiche: "Kalendarz, listy, przepisy, członkowie i ustawienia",
      rezept_bilder: "Obrazy przepisów", oeffentliche_rezepte: "Udostępnione przepisy", aufgaben: "Zadania",
      haushalt_verlauf: "Historia obowiązków domowych", kassen: "Kasy, portfele i umowy", ausgaben: "Transakcje",
      finanz_dokumente: "Dokumenty umów", dokumente: "Dokumenty", pinnwand_bilder: "Obrazy z tablicy",
      kalender_eigene: "Własne kalendarze", kalender_termine: "Wydarzenia", muellkalender: "Kalendarz odpadów",
      ortung: "Miejsca i lokalizacja", zuhause: "Dom", smarthome_zugaenge: "Inteligentny dom",
      dashboard_hintergruende: "Panel", apple_zugaenge: "iCloud", google_zugaenge: "Google",
    },
    liesmich: "README.txt",
    readme: [
      "pinn. – eksport danych",
      "",
      "{F}: {0}",
      "Utworzono: {1}, przez: {2} (pinn. {3})",
      "",
      "Zawartość:",
      "  pinn-export.json  opis eksportu (format, zawartość, lista plików)",
      "  daten/            wszystkie rekordy każdej kolekcji jako JSON (tak jak w PocketBase)",
      "  dateien/          dokumenty, paragony i obrazy: dateien/<kolekcja>/<identyfikator rekordu>/<plik>",
      "",
      "Nie uwzględniono: haseł, kodów PIN, danych dostępowych (iCloud, Google, Home Assistant),",
      "zalogowanych urządzeń, subskrypcji powiadomień push i historii lokalizacji z Traccar.",
      "",
      "Uwaga: ten plik zawiera finanse, dokumenty i karty awaryjne bez szyfrowania.",
      "Przechowuj go bezpiecznie.",
    ],
  };
  T.cs = {
    F: 'rodina', FW: 'společná domácnost', Fd: 'rodiny', FWd: 'společné domácnosti',
    titel: 'Export: {F}',
    intro: 'Všechna data {Fd} jako soubor ZIP – včetně dokumentů, účtenek a obrázků. Například pro přechod na jiný NAS nebo jako vlastní záloha.',
    lade: 'Kontroluje se obsah …', fehler: 'To se nepovedlo.',
    fehlerNetz: 'Žádné spojení s pinn. – zkontroluj prosím, že jsi v domácí síti nebo přes VPN.',
    serverFehlt: 'Na serveru stále chybí export.pb.js a pinn-export.js (pb_hooks).',
    familieWaehlen: 'Která {F}?', inhalt: 'Co přijde do ZIPu', eintraege: '{0} záznamů', dateienN: '{0} souborů',
    dokumente: 'Souborů celkem', groesse: 'Velikost (přibližně)',
    nichtDrin: 'Není zahrnuto',
    nichtDrinText: 'Hesla, PIN, přístupové údaje k iCloudu, Googlu a Home Assistant, přihlášená zařízení a odběry push oznámení. Na jiném NAS se prostě přihlásíš znovu. Historie poloh z Traccaru také není zahrnuta.',
    privat: 'Není zahrnuto, protože je soukromé: {0} pokladen, jejichž nejsi členem, a {1} kalendářů „Jen pro mě“ jiných profilů. Úplný export – např. pro přechod jinam – vytvoří hlavní správce.',
    voll: 'Úplný export – soukromé pokladny a kalendáře „Jen pro mě“ všech profilů jsou zahrnuty.',
    sicherheit: 'ZIP obsahuje finance, dokumenty a nouzové karty nešifrované. Uchovej ho prosím bezpečně a neposílej e-mailem.',
    gross: 'To je asi {0}. Na telefonu to může chvíli trvat – raději exportuj na počítači a nech pinn. mezitím otevřené.',
    starten: 'Vytvořit ZIP', abbrechen: 'Zrušit', schliessen: 'Zavřít', nochmal: 'Zkusit znovu',
    schrittDaten: 'Data: {0}', schrittDatei: 'Soubor {0} z {1}', packe: 'Sestavuje se ZIP …',
    offenLassen: 'Nech prosím pinn. otevřené, dokud export neskončí.',
    fertig: 'Export dokončen ✓', fertigText: '{0} záznamů a {1} souborů · {2}',
    speichern: 'Uložit ZIP', teilen: 'Sdílet nebo uložit do Souborů',
    speichernTipp: 'iPhone/iPad: „Sdílet“ → „Uložit do Souborů“. Počítač: „Uložit ZIP“ uloží soubor do složky stažených souborů.',
    fehlende: '{0} souborů se nepodařilo přečíst – jsou uvedeny v export-fehler.txt uvnitř ZIPu.',
    abgebrochen: 'Export zrušen.', zuGross: 'Export je větší než 4 GB – prostý ZIP to neunese.',
    keinAdmin: 'Export mohou vytvořit jen správci.',
    S: {
      familien: '{F}', benutzer: 'Profily', familien_daten: 'Kalendář, seznamy, recepty, členové a nastavení', familien_bereiche: 'Kalendář, seznamy, recepty, členové a nastavení',
      rezept_bilder: 'Obrázky receptů', oeffentliche_rezepte: 'Sdílené recepty', aufgaben: 'Úkoly',
      haushalt_verlauf: 'Historie domácnosti', kassen: 'Pokladny, portfolia a smlouvy', ausgaben: 'Transakce',
      finanz_dokumente: 'Dokumenty ke smlouvám', dokumente: 'Dokumenty', pinnwand_bilder: 'Obrázky z nástěnky',
      kalender_eigene: 'Vlastní kalendáře', kalender_termine: 'Události', muellkalender: 'Kalendář odpadu',
      ortung: 'Místa a poloha', zuhause: 'Domov', smarthome_zugaenge: 'Chytrá domácnost',
      dashboard_hintergruende: 'Dashboard', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'README.txt',
    readme: [
      'pinn. – export dat',
      '',
      '{F}: {0}',
      'Vytvořeno: {1} uživatelem {2} (pinn. {3})',
      '',
      'Obsah:',
      '  pinn-export.json  popis exportu (formát, obsah, seznam souborů)',
      '  daten/            všechny záznamy podle kolekcí jako JSON (tak, jak jsou uloženy v PocketBase)',
      '  dateien/          dokumenty, účtenky a obrázky: dateien/<kolekce>/<id záznamu>/<soubor>',
      '',
      'Není zahrnuto: hesla, PIN, přístupové údaje (iCloud, Google, Home Assistant),',
      'přihlášená zařízení, odběry push oznámení a historie poloh z Traccaru.',
      '',
      'Pozor: tento soubor obsahuje finance, dokumenty a nouzové karty nešifrované.',
      'Uchovej ho prosím bezpečně.',
    ],
  };

  // Swedish (since 1.156.0)
  T.sv = {
    F: 'familj', FW: 'hushåll', Fd: 'din familj', FWd: 'ditt hushåll',
    titel: 'Exportera {F}',
    intro: 'Alla data för {Fd} som en ZIP-fil – inklusive dokument, kvitton och bilder. Till exempel för att flytta till en annan NAS eller som egen säkerhetskopia.',
    lade: 'Kontrollerar innehållet …', fehler: 'Det fungerade inte.',
    fehlerNetz: 'Ingen anslutning till pinn. – kontrollera att du är på ditt hemnätverk eller VPN.',
    serverFehlt: 'export.pb.js och pinn-export.js (pb_hooks) saknas fortfarande på servern.',
    familieWaehlen: 'Välj {F}', inhalt: 'Det som hamnar i ZIP-filen', eintraege: '{0} poster', dateienN: '{0} filer',
    dokumente: 'Filer totalt', groesse: 'Storlek (ca)',
    nichtDrin: 'Ingår inte',
    nichtDrinText: 'Lösenord, PIN-koder, åtkomstdata för iCloud, Google och Home Assistant, inloggade enheter och push-prenumerationer. På en annan NAS loggar du helt enkelt in igen. Positionshistorik från Traccar ingår inte heller.',
    privat: 'Ingår inte eftersom privat: {0} kassa/kassor som du inte är medlem i och {1} kalender/kalendrar ”Bara för mig” från andra profiler. En fullständig export – t.ex. för en flytt – skapas av huvudadministratören.',
    voll: 'Fullständig export – privata kassor och kalendrar ”Bara för mig” från alla profiler ingår.',
    sicherheit: 'ZIP-filen innehåller ekonomi, dokument och nödkort okrypterade. Förvara den säkert och skicka den inte med e-post.',
    gross: 'Det är ungefär {0}. På en telefon kan det ta en stund – exportera hellre på en dator och låt pinn. vara öppet under tiden.',
    starten: 'Skapa ZIP', abbrechen: 'Avbryt', schliessen: 'Stäng', nochmal: 'Försök igen',
    schrittDaten: 'Data: {0}', schrittDatei: 'Fil {0} av {1}', packe: 'Sätter ihop ZIP-filen …',
    offenLassen: 'Låt pinn. vara öppet tills exporten är klar.',
    fertig: 'Exporten är klar ✓', fertigText: '{0} poster och {1} filer · {2}',
    speichern: 'Spara ZIP', teilen: 'Dela eller spara i Filer',
    speichernTipp: 'iPhone/iPad: ”Dela” → ”Spara i Filer”. Dator: ”Spara ZIP” lägger filen i din nedladdningsmapp.',
    fehlende: '{0} fil(er) kunde inte läsas – de listas i export-fehler.txt i ZIP-filen.',
    abgebrochen: 'Exporten avbröts.', zuGross: 'Exporten är större än 4 GB – en vanlig ZIP-fil kan inte rymma det.',
    keinAdmin: 'Bara administratörer kan skapa exporten.',
    S: {
      familien: '{F}', benutzer: 'Profiler', familien_daten: 'Kalender, listor, recept, medlemmar och inställningar', familien_bereiche: 'Kalender, listor, recept, medlemmar och inställningar',
      rezept_bilder: 'Receptbilder', oeffentliche_rezepte: 'Delade recept', aufgaben: 'Uppgifter',
      haushalt_verlauf: 'Hushållshistorik', kassen: 'Kassor, depåer och avtal', ausgaben: 'Transaktioner',
      finanz_dokumente: 'Avtalsdokument', dokumente: 'Dokument', pinnwand_bilder: 'Anslagstavlans bilder',
      kalender_eigene: 'Egna kalendrar', kalender_termine: 'Händelser', muellkalender: 'Sopkalender',
      ortung: 'Platser och position', zuhause: 'Hem', smarthome_zugaenge: 'Smarta hem',
      dashboard_hintergruende: 'Panel', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'README.txt',
    readme: [
      'pinn. – dataexport',
      '',
      '{F}: {0}',
      'Skapad: {1} av {2} (pinn. {3})',
      '',
      'Innehåll:',
      '  pinn-export.json  beskrivning av exporten (format, innehåll, fillista)',
      '  daten/            alla poster per samling som JSON (som lagrade i PocketBase)',
      '  dateien/          dokument, kvitton och bilder: dateien/<samling>/<post-id>/<fil>',
      '',
      'Ingår inte: lösenord, PIN-koder, åtkomstdata (iCloud, Google, Home Assistant),',
      'inloggade enheter, push-prenumerationer och positionshistorik från Traccar.',
      '',
      'Varning: den här filen innehåller ekonomi, dokument och nödkort okrypterade.',
      'Förvara den säkert.',
    ],
  };

  // Danish (since 1.157.0)
  T.da = {
    F: 'familie', FW: 'husstand', Fd: 'din familie', FWd: 'din husstand',
    titel: 'Eksportér {F}',
    intro: 'Alle data for {Fd} som en ZIP-fil – inklusive dokumenter, kvitteringer og billeder. For eksempel til flytning til en anden NAS eller som egen sikkerhedskopi.',
    lade: 'Kontrollerer indholdet …', fehler: 'Det virkede ikke.',
    fehlerNetz: 'Ingen forbindelse til pinn. – sørg for, at du er på dit hjemmenetværk eller VPN.',
    serverFehlt: 'export.pb.js og pinn-export.js (pb_hooks) mangler stadig på serveren.',
    familieWaehlen: 'Vælg {F}', inhalt: 'Det, der kommer i ZIP-filen', eintraege: '{0} poster', dateienN: '{0} filer',
    dokumente: 'Filer i alt', groesse: 'Størrelse (ca.)',
    nichtDrin: 'Er ikke med',
    nichtDrinText: 'Adgangskoder, PIN-koder, adgangsdata til iCloud, Google og Home Assistant, loggede enheder og push-abonnementer. På en anden NAS logger du blot ind igen. Positionshistorik fra Traccar er heller ikke med.',
    privat: 'Er ikke med, fordi det er privat: {0} kasse(r), du ikke er medlem af, og {1} kalender/kalendere »Kun for mig« fra andre profiler. En fuldstændig eksport – fx til en flytning – laves af hovedadministratoren.',
    voll: 'Fuldstændig eksport – private kasser og kalendere »Kun for mig« fra alle profiler er med.',
    sicherheit: 'ZIP-filen indeholder økonomi, dokumenter og nødkort ukrypteret. Opbevar den sikkert, og send den ikke med e-mail.',
    gross: 'Det er cirka {0}. På en telefon kan det tage et stykke tid – eksportér hellere på en computer, og lad pinn. være åben imens.',
    starten: 'Opret ZIP', abbrechen: 'Annullér', schliessen: 'Luk', nochmal: 'Prøv igen',
    schrittDaten: 'Data: {0}', schrittDatei: 'Fil {0} af {1}', packe: 'Samler ZIP-filen …',
    offenLassen: 'Lad pinn. være åben, indtil eksporten er færdig.',
    fertig: 'Eksporten er færdig ✓', fertigText: '{0} poster og {1} filer · {2}',
    speichern: 'Gem ZIP', teilen: 'Del eller gem i Filer',
    speichernTipp: 'iPhone/iPad: »Del« → »Gem i Filer«. Computer: »Gem ZIP« lægger filen i din downloadmappe.',
    fehlende: '{0} fil(er) kunne ikke læses – de står på listen i export-fehler.txt i ZIP-filen.',
    abgebrochen: 'Eksporten blev afbrudt.', zuGross: 'Eksporten er større end 4 GB – en almindelig ZIP-fil kan ikke rumme det.',
    keinAdmin: 'Kun administratorer kan oprette eksporten.',
    S: {
      familien: '{F}', benutzer: 'Profiler', familien_daten: 'Kalender, lister, opskrifter, medlemmer og indstillinger', familien_bereiche: 'Kalender, lister, opskrifter, medlemmer og indstillinger',
      rezept_bilder: 'Opskriftsbilleder', oeffentliche_rezepte: 'Delte opskrifter', aufgaben: 'Opgaver',
      haushalt_verlauf: 'Husholdningshistorik', kassen: 'Kasser, depoter og kontrakter', ausgaben: 'Transaktioner',
      finanz_dokumente: 'Kontraktdokumenter', dokumente: 'Dokumenter', pinnwand_bilder: 'Opslagstavlens billeder',
      kalender_eigene: 'Egne kalendere', kalender_termine: 'Begivenheder', muellkalender: 'Skraldekalender',
      ortung: 'Steder og position', zuhause: 'Hjem', smarthome_zugaenge: 'Smart home',
      dashboard_hintergruende: 'Panel', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'README.txt',
    readme: [
      'pinn. – dataeksport',
      '',
      '{F}: {0}',
      'Oprettet: {1} af {2} (pinn. {3})',
      '',
      'Indhold:',
      '  pinn-export.json  beskrivelse af eksporten (format, indhold, filliste)',
      '  daten/            alle poster pr. samling som JSON (som gemt i PocketBase)',
      '  dateien/          dokumenter, kvitteringer og billeder: dateien/<samling>/<post-id>/<fil>',
      '',
      'Er ikke med: adgangskoder, PIN-koder, adgangsdata (iCloud, Google, Home Assistant),',
      'loggede enheder, push-abonnementer og positionshistorik fra Traccar.',
      '',
      'Advarsel: Denne fil indeholder økonomi, dokumenter og nødkort ukrypteret.',
      'Opbevar den sikkert.',
    ],
  };

  // Norwegian Bokmål (since 1.158.0)
  T.nb = {
    F: 'familie', FW: 'husstand', Fd: 'din familie', FWd: 'din husstand',
    titel: 'Eksporter {F}',
    intro: 'Alle data for {Fd} som en ZIP-fil – inkludert dokumenter, kvitteringer og bilder. For eksempel for flytting til en annen NAS eller som egen sikkerhetskopi.',
    lade: 'Kontrollerer innholdet …', fehler: 'Det fungerte ikke.',
    fehlerNetz: 'Ingen forbindelse til pinn. – sørg for at du er på hjemmenettverket eller VPN.',
    serverFehlt: 'export.pb.js og pinn-export.js (pb_hooks) mangler fortsatt på serveren.',
    familieWaehlen: 'Velg {F}', inhalt: 'Dette kommer i ZIP-filen', eintraege: '{0} poster', dateienN: '{0} filer',
    dokumente: 'Filer totalt', groesse: 'Størrelse (ca.)',
    nichtDrin: 'Er ikke med',
    nichtDrinText: 'Passord, PIN-koder, tilgangsdata til iCloud, Google og Home Assistant, innloggede enheter og push-abonnementer. På en annen NAS logger du bare inn på nytt. Posisjonshistorikk fra Traccar er heller ikke med.',
    privat: 'Er ikke med fordi det er privat: {0} kasse(r) du ikke er medlem av, og {1} kalender/kalendere «Bare for meg» fra andre profiler. En fullstendig eksport – for eksempel ved flytting – lages av hovedadministratoren.',
    voll: 'Fullstendig eksport – private kasser og kalendere «Bare for meg» fra alle profiler er med.',
    sicherheit: 'ZIP-filen inneholder økonomi, dokumenter og nødkort ukryptert. Oppbevar den trygt, og ikke send den med e-post.',
    gross: 'Det er omtrent {0}. På en telefon kan det ta en stund – eksporter heller på en datamaskin, og la pinn. stå åpen imens.',
    starten: 'Lag ZIP', abbrechen: 'Avbryt', schliessen: 'Lukk', nochmal: 'Prøv igjen',
    schrittDaten: 'Data: {0}', schrittDatei: 'Fil {0} av {1}', packe: 'Pakker ZIP-filen …',
    offenLassen: 'La pinn. stå åpen til eksporten er ferdig.',
    fertig: 'Eksporten er ferdig ✓', fertigText: '{0} poster og {1} filer · {2}',
    speichern: 'Lagre ZIP', teilen: 'Del eller lagre i Filer',
    speichernTipp: 'iPhone/iPad: «Del» → «Arkiver i Filer». Datamaskin: «Lagre ZIP» legger filen i nedlastingsmappen din.',
    fehlende: '{0} fil(er) kunne ikke leses – de står i listen i export-fehler.txt i ZIP-filen.',
    abgebrochen: 'Eksporten ble avbrutt.', zuGross: 'Eksporten er større enn 4 GB – en vanlig ZIP-fil rommer ikke det.',
    keinAdmin: 'Bare administratorer kan opprette eksporten.',
    S: {
      familien: '{F}', benutzer: 'Profiler', familien_daten: 'Kalender, lister, oppskrifter, medlemmer og innstillinger', familien_bereiche: 'Kalender, lister, oppskrifter, medlemmer og innstillinger',
      rezept_bilder: 'Oppskriftsbilder', oeffentliche_rezepte: 'Delte oppskrifter', aufgaben: 'Oppgaver',
      haushalt_verlauf: 'Husholdningshistorikk', kassen: 'Kasser, depoter og kontrakter', ausgaben: 'Transaksjoner',
      finanz_dokumente: 'Kontraktdokumenter', dokumente: 'Dokumenter', pinnwand_bilder: 'Oppslagstavlens bilder',
      kalender_eigene: 'Egne kalendere', kalender_termine: 'Avtaler', muellkalender: 'Avfallskalender',
      ortung: 'Steder og posisjon', zuhause: 'Hjem', smarthome_zugaenge: 'Smarthus',
      dashboard_hintergruende: 'Panel', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'README.txt',
    readme: [
      'pinn. – dataeksport',
      '',
      '{F}: {0}',
      'Opprettet: {1} av {2} (pinn. {3})',
      '',
      'Innhold:',
      '  pinn-export.json  beskrivelse av eksporten (format, innhold, filliste)',
      '  daten/            alle poster per samling som JSON (slik de er lagret i PocketBase)',
      '  dateien/          dokumenter, kvitteringer og bilder: dateien/<samling>/<post-id>/<fil>',
      '',
      'Er ikke med: passord, PIN-koder, tilgangsdata (iCloud, Google, Home Assistant),',
      'innloggede enheter, push-abonnementer og posisjonshistorikk fra Traccar.',
      '',
      'Advarsel: Denne filen inneholder økonomi, dokumenter og nødkort ukryptert.',
      'Oppbevar den trygt.',
    ],
  };

  // Finnish (since 1.159.0)
  T.fi = {
    F: 'perhe', FW: 'kotitalous', Fd: 'perheesi', FWd: 'kotitaloutesi',
    titel: 'Vie {F}',
    intro: 'Kaikki {Fd} tiedot ZIP-tiedostona – myös asiakirjat, kuitit ja kuvat. Esimerkiksi siirtoa varten toiselle NAS-laitteelle tai omana varmuuskopiona.',
    lade: 'Tarkistetaan sisältöä …', fehler: 'Se ei onnistunut.',
    fehlerNetz: 'Ei yhteyttä pinn.:iin – varmista, että olet kotiverkossa tai VPN:ssä.',
    serverFehlt: 'export.pb.js ja pinn-export.js (pb_hooks) puuttuvat vielä palvelimelta.',
    familieWaehlen: 'Valitse {F}', inhalt: 'Tämä tulee ZIP-tiedostoon', eintraege: '{0} merkintää', dateienN: '{0} tiedostoa',
    dokumente: 'Tiedostoja yhteensä', groesse: 'Koko (n.)',
    nichtDrin: 'Ei mukana',
    nichtDrinText: 'Salasanat, PIN-koodit, iCloudin, Googlen ja Home Assistantin käyttötiedot, kirjautuneet laitteet ja push-tilaukset. Toisella NAS-laitteella kirjaudut vain uudelleen sisään. Traccarin sijaintihistoria ei myöskään ole mukana.',
    privat: 'Ei mukana, koska yksityinen: {0} kassa(a), joiden jäsen et ole, ja {1} kalenteri(a) ”Vain minulle” muilta profiileilta. Täydellisen viennin – esimerkiksi muuton yhteydessä – tekee pääylläpitäjä.',
    voll: 'Täydellinen vienti – kaikkien profiilien yksityiset kassat ja ”Vain minulle” -kalenterit ovat mukana.',
    sicherheit: 'ZIP-tiedosto sisältää talouden, asiakirjat ja hätäkortit salaamattomina. Säilytä se turvallisesti äläkä lähetä sitä sähköpostilla.',
    gross: 'Se on noin {0}. Puhelimella se voi kestää jonkin aikaa – vie mieluummin tietokoneella ja pidä pinn. auki sillä aikaa.',
    starten: 'Luo ZIP', abbrechen: 'Peruuta', schliessen: 'Sulje', nochmal: 'Yritä uudelleen',
    schrittDaten: 'Tiedot: {0}', schrittDatei: 'Tiedosto {0} / {1}', packe: 'Pakataan ZIP-tiedostoa …',
    offenLassen: 'Pidä pinn. auki, kunnes vienti on valmis.',
    fertig: 'Vienti on valmis ✓', fertigText: '{0} merkintää ja {1} tiedostoa · {2}',
    speichern: 'Tallenna ZIP', teilen: 'Jaa tai tallenna Tiedostoihin',
    speichernTipp: 'iPhone/iPad: ”Jaa” → ”Tallenna Tiedostoihin”. Tietokone: ”Tallenna ZIP” tallentaa tiedoston lataukset-kansioosi.',
    fehlende: '{0} tiedostoa ei voitu lukea – ne ovat ZIP-tiedoston luettelossa export-fehler.txt.',
    abgebrochen: 'Vienti keskeytettiin.', zuGross: 'Vienti on yli 4 Gt – tavallinen ZIP-tiedosto ei mahdu sitä.',
    keinAdmin: 'Vain ylläpitäjät voivat luoda viennin.',
    S: {
      familien: '{F}', benutzer: 'Profiilit', familien_daten: 'Kalenteri, listat, reseptit, jäsenet ja asetukset', familien_bereiche: 'Kalenteri, listat, reseptit, jäsenet ja asetukset',
      rezept_bilder: 'Reseptikuvat', oeffentliche_rezepte: 'Jaetut reseptit', aufgaben: 'Tehtävät',
      haushalt_verlauf: 'Kotitalouden historia', kassen: 'Kassat, salkut ja sopimukset', ausgaben: 'Tapahtumat',
      finanz_dokumente: 'Sopimusasiakirjat', dokumente: 'Asiakirjat', pinnwand_bilder: 'Ilmoitustaulun kuvat',
      kalender_eigene: 'Omat kalenterit', kalender_termine: 'Tapaamiset', muellkalender: 'Jätekalenteri',
      ortung: 'Paikat ja sijainti', zuhause: 'Koti', smarthome_zugaenge: 'Älykoti',
      dashboard_hintergruende: 'Paneeli', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'README.txt',
    readme: [
      'pinn. – tietojen vienti',
      '',
      '{F}: {0}',
      'Luotu: {1} / {2} (pinn. {3})',
      '',
      'Sisältö:',
      '  pinn-export.json  viennin kuvaus (muoto, sisältö, tiedostoluettelo)',
      '  daten/            kaikki merkinnät kokoelmittain JSON-muodossa (sellaisina kuin ne on tallennettu PocketBaseen)',
      '  dateien/          asiakirjat, kuitit ja kuvat: dateien/<kokoelma>/<merkinnän-id>/<tiedosto>',
      '',
      'Ei mukana: salasanat, PIN-koodit, käyttötiedot (iCloud, Google, Home Assistant),',
      'kirjautuneet laitteet, push-tilaukset ja Traccarin sijaintihistoria.',
      '',
      'Varoitus: tämä tiedosto sisältää talouden, asiakirjat ja hätäkortit salaamattomina.',
      'Säilytä se turvallisesti.',
    ],
  };

  // Hungarian (since 1.160.0)
  T.hu = {
    F: 'család', FW: 'háztartás', Fd: 'családod', FWd: 'háztartásod',
    titel: '{F} exportálása',
    intro: 'A(z) {Fd} összes adata ZIP-fájlként – a dokumentumokat, blokkokat és képeket is beleértve. Például másik NAS-ra költözéshez vagy saját biztonsági mentésként.',
    lade: 'Tartalom ellenőrzése …', fehler: 'Ez nem sikerült.',
    fehlerNetz: 'A pinn. nem érhető el – győződj meg róla, hogy az otthoni hálózatban vagy VPN-en vagy.',
    serverFehlt: 'Az export.pb.js és a pinn-export.js (pb_hooks) még hiányzik a szerverről.',
    familieWaehlen: '{F} kiválasztása', inhalt: 'Ez kerül a ZIP-fájlba', eintraege: '{0} bejegyzés', dateienN: '{0} fájl',
    dokumente: 'Fájlok összesen', groesse: 'Méret (kb.)',
    nichtDrin: 'Nem része',
    nichtDrinText: 'A jelszavak, PIN-kódok, az iCloud, a Google és a Home Assistant hozzáférési adatai, a bejelentkezett eszközök és a push-feliratkozások. A másik NAS-on egyszerűen újra bejelentkezel. A Traccar helyzetelőzményei sem részei.',
    privat: 'Nem része, mert privát: {0} olyan alap, amelynek nem vagy tagja, és {1} „Csak nekem” naptár más profiloktól. A teljes exportot – például költözéskor – a főadminisztrátor készítheti el.',
    voll: 'Teljes export – minden profil privát alapjai és „Csak nekem” naptárai benne vannak.',
    sicherheit: 'A ZIP-fájl a pénzügyeket, a dokumentumokat és a segélykártyákat titkosítatlanul tartalmazza. Tárold biztonságos helyen, és ne küldd el e-mailben.',
    gross: 'Ez kb. {0}. Telefonon eltarthat egy ideig – inkább számítógépen exportálj, és közben tartsd nyitva a pinn.-t.',
    starten: 'ZIP létrehozása', abbrechen: 'Mégse', schliessen: 'Bezárás', nochmal: 'Újra',
    schrittDaten: 'Adatok: {0}', schrittDatei: '{0}. fájl / {1}', packe: 'ZIP-fájl csomagolása …',
    offenLassen: 'Tartsd nyitva a pinn.-t, amíg az export el nem készül.',
    fertig: 'Az export elkészült ✓', fertigText: '{0} bejegyzés és {1} fájl · {2}',
    speichern: 'ZIP mentése', teilen: 'Megosztás vagy mentés a Fájlokba',
    speichernTipp: 'iPhone/iPad: „Megosztás” → „Mentés a Fájlokba”. Számítógép: a „ZIP mentése” a fájlt a Letöltések mappába menti.',
    fehlende: '{0} fájlt nem sikerült beolvasni – ezeket az export-fehler.txt listázza a ZIP-fájlban.',
    abgebrochen: 'Az export megszakítva.', zuGross: 'Az export 4 GB-nál nagyobb – egy hagyományos ZIP-fájlba nem fér bele.',
    keinAdmin: 'Exportot csak adminisztrátorok készíthetnek.',
    S: {
      familien: '{F}', benutzer: 'Profilok', familien_daten: 'Naptár, listák, receptek, tagok és beállítások', familien_bereiche: 'Naptár, listák, receptek, tagok és beállítások',
      rezept_bilder: 'Receptképek', oeffentliche_rezepte: 'Megosztott receptek', aufgaben: 'Feladatok',
      haushalt_verlauf: 'Háztartási előzmények', kassen: 'Alapok, portfóliók és szerződések', ausgaben: 'Tranzakciók',
      finanz_dokumente: 'Szerződéses dokumentumok', dokumente: 'Dokumentumok', pinnwand_bilder: 'Faliújság-képek',
      kalender_eigene: 'Saját naptárak', kalender_termine: 'Időpontok', muellkalender: 'Hulladéknaptár',
      ortung: 'Helyek és helyzet', zuhause: 'Otthon', smarthome_zugaenge: 'Okosotthon',
      dashboard_hintergruende: 'Műszerfal', apple_zugaenge: 'iCloud', google_zugaenge: 'Google',
    },
    liesmich: 'README.txt',
    readme: [
      'pinn. – adatexport',
      '',
      '{F}: {0}',
      'Létrehozva: {1} / {2} (pinn. {3})',
      '',
      'Tartalom:',
      '  pinn-export.json  az export leírása (formátum, tartalom, fájllista)',
      '  daten/            minden bejegyzés gyűjteményenként JSON-formátumban (úgy, ahogy a PocketBase-ben tárolva vannak)',
      '  dateien/          dokumentumok, blokkok és képek: dateien/<gyűjtemény>/<bejegyzés-azonosító>/<fájl>',
      '',
      'Nem része: jelszavak, PIN-kódok, hozzáférési adatok (iCloud, Google, Home Assistant),',
      'bejelentkezett eszközök, push-feliratkozások és a Traccar helyzetelőzményei.',
      '',
      'Figyelem: ez a fájl a pénzügyeket, a dokumentumokat és a segélykártyákat titkosítatlanul tartalmazza.',
      'Tárold biztonságos helyen.',
    ],
  };

  T.uk = {
    F: "сім’я", FW: "спільна квартира", Fd: "сім’ї", FWd: "спільної квартири",
    titel: "Експорт: {F}",
    intro: "Усі дані {Fd} як файл ZIP – разом із документами, чеками та зображеннями. Наприклад, щоб перенести на інший NAS або як власну резервну копію.",
    lade: "Перевірка вмісту …", fehler: "Не вийшло.",
    fehlerNetz: "Немає зв’язку з pinn. – переконайся, що ти в домашній мережі або через VPN.",
    serverFehlt: "На сервері ще немає export.pb.js і pinn-export.js (pb_hooks).",
    familieWaehlen: "Обери зі списку ({F})", inhalt: "Що потрапить до ZIP", eintraege: "Записи: {0}", dateienN: "Файли: {0}",
    dokumente: "Файлів загалом", groesse: "Розмір (прибл.)",
    nichtDrin: "Не включено",
    nichtDrinText: "Паролі, PIN-коди, дані доступу до iCloud, Google і Home Assistant, виконані входи на пристроях і підписки на push-сповіщення. На іншому NAS ти просто увійдеш знову. Історія місцезнаходження з Traccar також не включена.",
    privat: "Не включено, бо приватне: каси, учасником яких ти не є (кількість: {0}), та календарі «Лише для мене» інших профілів (кількість: {1}). Повний експорт – наприклад, для переїзду – створює головний адміністратор.",
    voll: "Повний експорт – разом із приватними касами та календарями «Лише для мене» всіх профілів.",
    sicherheit: "ZIP містить фінанси, документи та екстрені картки без шифрування. Зберігай його надійно й не надсилай е-поштою.",
    gross: "Це приблизно {0}. На телефоні це може тривати доволі довго – краще експортувати на комп’ютері й тримати pinn. відкритим.",
    starten: "Створити ZIP", abbrechen: "Скасувати", schliessen: "Закрити", nochmal: "Спробувати ще раз",
    schrittDaten: "Дані: {0}", schrittDatei: "Файл {0} з {1}", packe: "Збирання ZIP …",
    offenLassen: "Тримай pinn. відкритим, доки експорт не завершиться.",
    fertig: "Експорт завершено ✓", fertigText: "Записи: {0} · файли: {1} · {2}",
    speichern: "Зберегти ZIP", teilen: "Поділитися або зберегти у «Файли»",
    speichernTipp: "iPhone/iPad: «Поділитися» → «Зберегти у «Файли»». Комп’ютер: «Зберегти ZIP» кладе файл у теку завантажень.",
    fehlende: "Не вдалося прочитати файли (кількість: {0}) – вони перелічені у файлі export-fehler.txt усередині ZIP.",
    abgebrochen: "Експорт скасовано.", zuGross: "Експорт більший за 4 ГБ – звичайний ZIP стільки не вмістить.",
    keinAdmin: "Створювати експорт можуть лише адміністратори.",
    S: {
      familien: "{F}", benutzer: "Профілі", familien_daten: "Календар, списки, рецепти, учасники й налаштування", familien_bereiche: "Календар, списки, рецепти, учасники й налаштування",
      rezept_bilder: "Зображення рецептів", oeffentliche_rezepte: "Спільні рецепти", aufgaben: "Завдання",
      haushalt_verlauf: "Історія домашніх справ", kassen: "Каси, портфелі та договори", ausgaben: "Операції",
      finanz_dokumente: "Документи договорів", dokumente: "Документи", pinnwand_bilder: "Зображення з дошки",
      kalender_eigene: "Власні календарі", kalender_termine: "Події", muellkalender: "Календар вивезення сміття",
      ortung: "Місця й місцезнаходження", zuhause: "Дім", smarthome_zugaenge: "Розумний дім",
      dashboard_hintergruende: "Панель", apple_zugaenge: "iCloud", google_zugaenge: "Google",
    },
    liesmich: "README.txt",
    readme: [
      "pinn. – експорт даних",
      "",
      "{F}: {0}",
      "Створено: {1}, ким: {2} (pinn. {3})",
      "",
      "Вміст:",
      "  pinn-export.json  опис експорту (формат, вміст, список файлів)",
      "  daten/            усі записи кожної колекції як JSON (так, як у PocketBase)",
      "  dateien/          документи, чеки та зображення: dateien/<колекція>/<ідентифікатор запису>/<файл>",
      "",
      "Не включено: паролі, PIN-коди, дані доступу (iCloud, Google, Home Assistant),",
      "виконані входи на пристроях, підписки на push-сповіщення та історію місцезнаходження з Traccar.",
      "",
      "Увага: цей файл містить фінанси, документи та екстрені картки без шифрування.",
      "Зберігай його надійно.",
    ],
  };

  var S = { opts: {}, lang: 'en', wg: false, info: null, familie: '', laeuft: false, abbruch: false, ergebnis: null, url: '' };

  /* ---------- Texts ---------- */
  function terms(s) {
    var L = T[S.lang] || T.en;
    var F = S.wg ? L.FW : L.F, Fd = S.wg ? L.FWd : L.Fd;
    return String(s).replace(/\{Fd\}/g, Fd).replace(/\{F\}/g, F);
  }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function t(key) {
    var L = T[S.lang] || T.en;
    var s = L[key] !== undefined ? L[key] : (T.en[key] !== undefined ? T.en[key] : key);
    if (Array.isArray(s)) s = s.join('\n');
    s = terms(s);
    for (var i = 1; i < arguments.length; i++) s = s.split('{' + (i - 1) + '}').join(String(arguments[i]));
    return s;
  }
  function label(name) {
    var L = T[S.lang] || T.en;
    var own = '';
    try { if (typeof window.paExportLabel === 'function') own = window.paExportLabel(name); } catch (e) { own = ''; } // collections of add-ons
    var s = (L.S && L.S[name]) || (T.en.S[name]) || own || name;
    return cap(terms(s));
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function locale() { return { de: 'de-DE', en: 'en-GB', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', pt: 'pt-BR', zh: 'zh-CN', ja: 'ja-JP', ko: 'ko-KR', ru: 'ru-RU', nl: 'nl-NL', tr: 'tr-TR', pl: 'pl-PL', uk: 'uk-UA', cs: 'cs-CZ', sv: 'sv-SE', da: 'da-DK' }[S.lang] || 'en-GB'; }
  function zahl(n) { try { return Number(n || 0).toLocaleString(locale()); } catch (e) { return String(n || 0); } }
  function groesse(b) {
    b = Number(b) || 0;
    var u = ['B', 'KB', 'MB', 'GB'], i = 0;
    while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    var d = i === 0 ? 0 : (b < 10 ? 1 : 0);
    try { return b.toLocaleString(locale(), { maximumFractionDigits: d, minimumFractionDigits: d }) + ' ' + u[i]; } catch (e) { return b.toFixed(d) + ' ' + u[i]; }
  }

  /* ---------- Server ---------- */
  function api(url) {
    var f = S.opts.apiFetch || window.fetch.bind(window);
    return f(url, { cache: 'no-store' }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok) {
          var e = new Error(body.error || ('HTTP ' + res.status));
          e.status = res.status; e.code = body.code || '';
          throw e;
        }
        return body;
      });
    }, function () { var e = new Error(t('fehlerNetz')); e.code = 'netz'; throw e; });
  }
  function apiBytes(url) {
    var f = S.opts.apiFetch || window.fetch.bind(window);
    return f(url, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          var e = new Error(body.error || ('HTTP ' + res.status)); e.status = res.status; e.code = body.code || ''; throw e;
        });
      }
      return res.arrayBuffer();
    }, function () { var e = new Error(t('fehlerNetz')); e.code = 'netz'; throw e; });
  }
  function q(obj) {
    return Object.keys(obj).filter(function (k) { return obj[k] !== undefined && obj[k] !== null && obj[k] !== ''; })
      .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(obj[k]); }).join('&');
  }

  /* ---------- ZIP (in the browser) ---------- */
  var CRC_T = (function () {
    var tbl = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      tbl[n] = c >>> 0;
    }
    return tbl;
  })();
  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0, n = u8.length; i < n; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  var ENC = new TextEncoder();
  function deflate(u8) {
    if (!window.CompressionStream || !window.Response || !window.Blob || !Blob.prototype.stream) return Promise.resolve(null);
    var cs;
    try { cs = new CompressionStream('deflate-raw'); } catch (e) { return Promise.resolve(null); }
    try {
      return new Response(new Blob([u8]).stream().pipeThrough(cs)).arrayBuffer()
        .then(function (b) { return new Uint8Array(b); }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  function dosZeit(d) {
    return {
      time: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31),
      date: (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31),
    };
  }
  function Zip() { this.parts = []; this.zentral = []; this.offset = 0; this.anzahl = 0; this.dz = dosZeit(new Date()); }
  // name: path in the ZIP; u8: content; packen: try to compress
  Zip.prototype.add = function (name, u8, packen) {
    var self = this;
    var crc = crc32(u8);
    var p = packen && u8.length > 512 ? deflate(u8) : Promise.resolve(null);
    return p.then(function (z) {
      var methode = 0, daten = u8;
      if (z && z.length < u8.length) { methode = 8; daten = z; }
      if (self.offset + daten.length + 1024 > 0xFFFFFFFF) { var e = new Error(t('zuGross')); e.code = 'gross'; throw e; }
      var nb = ENC.encode(name);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(8, methode, true); h.setUint16(10, self.dz.time, true); h.setUint16(12, self.dz.date, true);
      h.setUint32(14, crc, true); h.setUint32(18, daten.length, true); h.setUint32(22, u8.length, true);
      h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, methode, true); c.setUint16(12, self.dz.time, true); c.setUint16(14, self.dz.date, true);
      c.setUint32(16, crc, true); c.setUint32(20, daten.length, true); c.setUint32(24, u8.length, true);
      c.setUint16(28, nb.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true);
      c.setUint16(36, 0, true); c.setUint32(38, 0, true); c.setUint32(42, self.offset, true);
      self.parts.push(new Uint8Array(h.buffer), nb, new Blob([daten]));
      self.zentral.push(new Uint8Array(c.buffer), nb);
      self.offset += 30 + nb.length + daten.length;
      self.anzahl++;
    });
  };
  Zip.prototype.addText = function (name, text, packen) { return this.add(name, ENC.encode(text), packen !== false); };
  Zip.prototype.blob = function () {
    var cdGroesse = 0;
    this.zentral.forEach(function (x) { cdGroesse += x.length; });
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(4, 0, true); e.setUint16(6, 0, true);
    e.setUint16(8, this.anzahl & 0xFFFF, true); e.setUint16(10, this.anzahl & 0xFFFF, true);
    e.setUint32(12, cdGroesse, true); e.setUint32(16, this.offset, true); e.setUint16(20, 0, true);
    return new Blob(this.parts.concat(this.zentral, [new Uint8Array(e.buffer)]), { type: 'application/zip' });
  };
  function sicher(s) {
    s = String(s || '').replace(/[\u0000-\u001f\u007f\/\\:*?"<>|]+/g, '_').replace(/^\.+/, '_').trim();
    return s.slice(0, 180) || 'datei';
  }
  function slug(s) {
    var x = String(s || '').normalize ? String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '') : String(s || '');
    x = x.replace(/ß/g, 'ss').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
    return x.slice(0, 40) || 'familie';
  }
  function heute() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* ---------- Export ---------- */
  function exportieren() {
    if (S.laeuft) return;
    S.laeuft = true; S.abbruch = false; S.ergebnis = null; S.meldung = null; freigeben();
    render();
    var info = S.info, fam = info.familie.id;
    var zip = new Zip();
    var manifest = {
      format: info.format || 'pinn-familien-export', formatVersion: info.formatVersion || 1,
      appVersion: info.version || '', exportiert: new Date().toISOString(), exportiertVon: info.exportiertVon || '',
      sprache: S.lang, familie: info.familie, vollstaendig: !!info.vollstaendig,
      ausgelassen: info.ausgelassen || {}, nichtEnthalten: info.nichtEnthalten || [],
      sammlungen: {}, dateien: [], fehlend: [],
    };
    var eintraege = 0, dateiListe = [];
    var listeS = (info.sammlungen || []).slice();
    var stop = function () { if (S.abbruch) { var e = new Error(t('abgebrochen')); e.code = 'abbruch'; throw e; } };

    // 1) Collections
    var kette = Promise.resolve();
    listeS.forEach(function (s) {
      kette = kette.then(function () {
        stop();
        fortschritt(t('schrittDaten', label(s.name)), 0);
        return api('/api/pinn/export/sammlung?' + q({ familie: fam, name: s.name })).then(function (r) {
          stop();
          var recs = r.datensaetze || [];
          eintraege += recs.length;
          manifest.sammlungen[s.name] = { datei: 'daten/' + s.name + '.json', anzahl: recs.length, bezeichnung: label(s.name) };
          (r.dateien || []).forEach(function (d) { d.sammlung = s.name; dateiListe.push(d); });
          return zip.addText('daten/' + s.name + '.json', JSON.stringify(recs, null, 1), true);
        });
      });
    });

    // 2) Files – one after another, so that the NAS and battery stay relaxed
    kette = kette.then(function () {
      var i = 0, n = dateiListe.length;
      function naechste() {
        stop();
        if (i >= n) return Promise.resolve();
        var d = dateiListe[i++];
        fortschritt(t('schrittDatei', zahl(i), zahl(n)), n ? i / n : 1);
        var pfad = 'dateien/' + sicher(d.sammlung) + '/' + sicher(d.datensatz) + '/' + sicher(d.name);
        return apiBytes('/api/pinn/export/datei?' + q({ familie: fam, sammlung: d.sammlung, datensatz: d.datensatz, name: d.name }))
          .then(function (buf) {
            stop();
            var u8 = new Uint8Array(buf);
            manifest.dateien.push({ pfad: pfad, sammlung: d.sammlung, datensatz: d.datensatz, feld: d.feld, name: d.name, groesse: u8.length });
            return zip.add(pfad, u8, false);
          }, function (err) {
            if (err.code === 'netz' || err.code === 'abbruch' || err.code === 'gross') throw err;
            manifest.fehlend.push({ sammlung: d.sammlung, datensatz: d.datensatz, name: d.name, fehler: err.message });
          })
          .then(naechste);
      }
      return naechste();
    });

    // 3) Description, read-me, ZIP
    kette = kette.then(function () {
      stop();
      fortschritt(t('packe'), 1);
      var L = T[S.lang] || T.en;
      var readme = function (lang) {
        var keep = S.lang; S.lang = lang;
        var txt = t('readme', info.familie.name, new Date().toLocaleString(locale()), info.exportiertVon || '-', info.version || '-');
        S.lang = keep; return txt.split('\n').map(cap).join('\n') + '\n';
      };
      var arbeit = [
        zip.addText('pinn-export.json', JSON.stringify(manifest, null, 2), true),
        zip.addText((L.liesmich || 'README.txt'), readme(S.lang), false),
      ];
      if (S.lang !== 'en') arbeit.push(zip.addText('README.txt', readme('en'), false));
      if (manifest.fehlend.length) {
        arbeit.push(zip.addText('export-fehler.txt', manifest.fehlend.map(function (f) {
          return f.sammlung + '/' + f.datensatz + '/' + f.name + '  –  ' + f.fehler;
        }).join('\n') + '\n', false));
      }
      return Promise.all(arbeit);
    }).then(function () {
      var blob = zip.blob();
      var name = 'pinn-export_' + slug(info.familie.name) + '_' + heute() + '.zip';
      S.ergebnis = { blob: blob, name: name, eintraege: eintraege, dateien: manifest.dateien.length, fehlend: manifest.fehlend.length };
      try { S.url = URL.createObjectURL(blob); } catch (e) { S.url = ''; }
      S.laeuft = false;
      render();
    }, function (err) {
      S.laeuft = false;
      S.meldung = err.code === 'abbruch' ? { art: 'info', text: t('abgebrochen') } : { art: 'err', text: err.message || t('fehler') };
      render();
    });
  }

  function freigeben() {
    if (S.url) { try { URL.revokeObjectURL(S.url); } catch (e) { /* ignore */ } }
    S.url = '';
  }
  function teilen() {
    var r = S.ergebnis;
    if (!r) return;
    try {
      var file = new File([r.blob], r.name, { type: 'application/zip' });
      navigator.share({ files: [file], title: r.name }).catch(function () { /* cancelled */ });
    } catch (e) { /* not possible */ }
  }
  function kannTeilen() {
    try {
      if (!navigator.share || !navigator.canShare || !window.File) return false;
      return navigator.canShare({ files: [new File([new Uint8Array(1)], 'x.zip', { type: 'application/zip' })] });
    } catch (e) { return false; }
  }

  /* ---------- User interface ---------- */
  var CSS =
    '#pxScreen{position:fixed;inset:0;z-index:9990;display:flex;align-items:flex-end;justify-content:center;background:rgba(20,20,18,.42);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}' +
    '#pxScreen.hidden{display:none}' +
    '@media (min-width:700px){#pxScreen{align-items:center}}' +
    '.px-sheet{width:100%;max-width:560px;max-height:92vh;max-height:92dvh;overflow:auto;-webkit-overflow-scrolling:touch;background:var(--c-bg,#F7F4EE);color:var(--c-ink,#25231F);border-radius:1.3rem 1.3rem 0 0;padding:1.25rem 1.2rem calc(1.2rem + env(safe-area-inset-bottom,0px));box-shadow:0 -8px 40px rgba(0,0,0,.18);font-family:inherit}' +
    '@media (min-width:700px){.px-sheet{border-radius:1.3rem;padding-bottom:1.3rem}}' +
    'html.dark .px-sheet{background:#1a1c1e;color:#ECEAE4}' +
    '.px-head{display:flex;align-items:center;gap:.6rem;margin-bottom:.35rem}.px-head h2{font-size:1.3rem;font-weight:650;margin:0;flex:1;line-height:1.25}' +
    '.px-x{border:0;background:rgba(37,35,31,.07);width:32px;height:32px;border-radius:50%;font-size:1.05rem;cursor:pointer;color:inherit;flex-shrink:0}' +
    'html.dark .px-x{background:rgba(255,255,255,.1)}' +
    '.px-p{font-size:.88rem;line-height:1.55;opacity:.8;margin:0 0 .9rem}' +
    '.px-label{display:block;font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;opacity:.6;margin:1rem 0 .35rem}' +
    '.px-select{width:100%;border:1px solid rgba(37,35,31,.18);border-radius:.65rem;padding:.6rem .7rem;font-size:16px;background:#fff;color:inherit;font-family:inherit}' +
    'html.dark .px-select{background:#212427;border-color:rgba(255,255,255,.16)}' +
    '.px-sum{border:1px solid rgba(37,35,31,.1);border-radius:.85rem;overflow:hidden;background:rgba(255,255,255,.6)}' +
    'html.dark .px-sum{border-color:rgba(255,255,255,.12);background:rgba(255,255,255,.04)}' +
    '.px-row{display:flex;justify-content:space-between;gap:.8rem;padding:.55rem .8rem;font-size:.85rem;border-top:1px solid rgba(37,35,31,.07)}.px-row:first-child{border-top:0}' +
    'html.dark .px-row{border-color:rgba(255,255,255,.08)}' +
    '.px-rl{min-width:0}.px-rv{opacity:.65;text-align:right;white-space:nowrap}.px-row.px-tot{font-weight:600}' +
    '.px-msg{font-size:.82rem;border-radius:.7rem;padding:.6rem .75rem;margin-top:.7rem;line-height:1.45}' +
    '.px-msg.ok{background:rgba(46,160,67,.12);color:#1d6f33}.px-msg.err{background:rgba(229,72,77,.11);color:#a8232a}' +
    '.px-msg.warn{background:rgba(214,158,46,.14);color:#7a5410}.px-msg.info{background:color-mix(in srgb,var(--c-pine,#00374A) 8%,transparent)}' +
    'html.dark .px-msg.ok{color:#7fd896}html.dark .px-msg.err{color:#ff9a9e}html.dark .px-msg.warn{color:#f0c674}' +
    '.px-nav{display:flex;gap:.5rem;margin-top:1.1rem;align-items:center;flex-wrap:wrap}.px-nav .px-btn{margin-left:auto}' +
    '.px-btn{border:0;border-radius:.75rem;padding:.72rem 1.15rem;font-size:.92rem;font-weight:600;background:var(--c-pine,#00374A);color:#fff;cursor:pointer;font-family:inherit;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:.4rem}' +
    '.px-btn:disabled{opacity:.55;cursor:default}' +
    '.px-btn2{border:1px solid rgba(37,35,31,.18);border-radius:.75rem;padding:.62rem 1rem;font-size:.86rem;font-weight:500;background:transparent;color:inherit;cursor:pointer;font-family:inherit}' +
    'html.dark .px-btn2{border-color:rgba(255,255,255,.18)}' +
    '.px-full{width:100%;margin-top:.55rem}' +
    '.px-bar{height:8px;border-radius:5px;background:rgba(37,35,31,.08);overflow:hidden;margin:1rem 0 .5rem}html.dark .px-bar{background:rgba(255,255,255,.1)}' +
    '.px-bar>i{display:block;height:100%;width:0;background:var(--c-pine,#00374A);border-radius:5px;transition:width .25s ease}' +
    'html.dark .px-bar>i{background:#5fa8c2}' +
    '.px-step{font-size:.85rem;opacity:.8;min-height:1.3em}' +
    '.px-big{font-size:2.2rem;text-align:center;margin:.4rem 0 .2rem}';

  function ensureRoot() {
    if (!document.getElementById('px-style')) {
      var st = document.createElement('style');
      st.id = 'px-style'; st.textContent = CSS;
      document.head.appendChild(st);
    }
    var root = document.getElementById('pxScreen');
    if (!root) {
      root = document.createElement('div');
      root.id = 'pxScreen';
      root.setAttribute('data-no-i18n', ''); root.setAttribute('data-no-term', ''); root.setAttribute('translate', 'no');
      root.innerHTML = '<div class="px-sheet" role="dialog" aria-modal="true" id="px_sheet"></div>';
      document.body.appendChild(root);
      root.addEventListener('click', onClick);
      root.addEventListener('change', onChange);
    }
    root.classList.remove('hidden');
    S.root = root;
    return root;
  }
  function kopf() {
    return '<div class="px-head"><h2>' + esc(t('titel')) + '</h2>' +
      (S.laeuft ? '' : '<button type="button" class="px-x" data-px="schliessen" aria-label="' + esc(t('schliessen')) + '">✕</button>') + '</div>';
  }
  function msg(art, text) { return '<div class="px-msg ' + art + '">' + esc(text) + '</div>'; }

  function render() {
    if (!S.root) return;
    var el = S.root.querySelector('#px_sheet');
    var h = kopf();

    if (S.laeuft) {
      h += '<p class="px-p">' + esc(t('offenLassen')) + '</p>' +
        '<div class="px-bar"><i id="px_bar"></i></div><div class="px-step" id="px_step">' + esc(t('lade')) + '</div>' +
        '<div class="px-nav"><button type="button" class="px-btn2" data-px="abbrechen">' + esc(t('abbrechen')) + '</button></div>';
      el.innerHTML = h;
      return;
    }

    if (S.ergebnis) {
      var r = S.ergebnis;
      h += '<div class="px-big">📦</div><p class="px-p" style="text-align:center;margin-bottom:.3rem"><b>' + esc(t('fertig')) + '</b></p>' +
        '<p class="px-p" style="text-align:center">' + esc(t('fertigText', zahl(r.eintraege), zahl(r.dateien), groesse(r.blob.size))) + '</p>';
      if (r.fehlend) h += msg('warn', t('fehlende', zahl(r.fehlend)));
      if (kannTeilen()) h += '<button type="button" class="px-btn px-full" data-px="teilen">' + esc(t('teilen')) + '</button>';
      if (S.url) {
        h += '<a class="' + (kannTeilen() ? 'px-btn2' : 'px-btn') + ' px-full" style="display:flex;justify-content:center;text-decoration:none;box-sizing:border-box" href="' + esc(S.url) +
          '" download="' + esc(r.name) + '">' + esc(t('speichern')) + '</a>';
      }
      h += '<p class="px-p" style="margin-top:.8rem;font-size:.78rem">' + esc(t('speichernTipp')) + '</p>' + msg('info', t('sicherheit'));
      h += '<div class="px-nav"><button type="button" class="px-btn" data-px="schliessen">' + esc(t('schliessen')) + '</button></div>';
      el.innerHTML = h;
      return;
    }

    if (!S.info) {
      h += S.meldung ? msg(S.meldung.art, S.meldung.text) +
        '<div class="px-nav"><button type="button" class="px-btn2" data-px="schliessen">' + esc(t('schliessen')) + '</button>' +
        '<button type="button" class="px-btn" data-px="laden">' + esc(t('nochmal')) + '</button></div>'
        : '<p class="px-p">' + esc(t('lade')) + '</p>';
      el.innerHTML = h;
      return;
    }

    var info = S.info;
    h += '<p class="px-p">' + esc(t('intro')) + '</p>';
    if (info.familien && info.familien.length > 1) {
      h += '<label class="px-label" for="px_fam">' + esc(cap(t('familieWaehlen'))) + '</label><select class="px-select" id="px_fam">';
      info.familien.forEach(function (f) {
        h += '<option value="' + esc(f.id) + '"' + (f.id === info.familie.id ? ' selected' : '') + '>' + esc(f.name) + '</option>';
      });
      h += '</select>';
    }
    h += '<span class="px-label">' + esc(t('inhalt')) + (info.familien && info.familien.length > 1 ? '' : ' · ' + esc(info.familie.name)) + '</span><div class="px-sum">';
    var summe = 0;
    (info.sammlungen || []).forEach(function (s) {
      summe += s.anzahl;
      h += '<div class="px-row"><span class="px-rl">' + esc(label(s.name)) + '</span><span class="px-rv">' +
        esc(t('eintraege', zahl(s.anzahl))) + (s.dateien ? ' · ' + esc(t('dateienN', zahl(s.dateien))) : '') + '</span></div>';
    });
    h += '<div class="px-row px-tot"><span class="px-rl">' + esc(t('dokumente')) + '</span><span class="px-rv">' + esc(zahl(info.dateien)) + '</span></div>';
    if (info.bytes) h += '<div class="px-row px-tot"><span class="px-rl">' + esc(t('groesse')) + '</span><span class="px-rv">' + esc(groesse(info.bytes)) + '</span></div>';
    h += '</div>';

    var a = info.ausgelassen || {};
    if (info.vollstaendig) h += msg('info', t('voll'));
    else if ((a.kassen || 0) + (a.kalender || 0) > 0) h += msg('warn', t('privat', zahl(a.kassen || 0), zahl(a.kalender || 0)));
    h += '<span class="px-label">' + esc(t('nichtDrin')) + '</span><p class="px-p" style="font-size:.8rem;margin:0">' + esc(t('nichtDrinText')) + '</p>';
    if ((info.bytes || 0) > 300 * 1024 * 1024) h += msg('warn', t('gross', groesse(info.bytes)));
    h += msg('info', t('sicherheit'));
    if (S.meldung) h += msg(S.meldung.art, S.meldung.text);
    h += '<div class="px-nav"><button type="button" class="px-btn2" data-px="schliessen">' + esc(t('abbrechen')) + '</button>' +
      '<button type="button" class="px-btn" data-px="starten"' + (summe ? '' : ' disabled') + '>⬇︎ ' + esc(t('starten')) + '</button></div>';
    el.innerHTML = h;
  }

  function fortschritt(text, anteil) {
    if (!S.root) return;
    var st = S.root.querySelector('#px_step'), bar = S.root.querySelector('#px_bar');
    if (st) st.textContent = text;
    if (bar && anteil !== undefined && anteil !== null) bar.style.width = Math.max(3, Math.min(100, Math.round(anteil * 100))) + '%';
  }

  function laden(familie) {
    S.info = null; S.meldung = null; render();
    return api('/api/pinn/export/uebersicht?' + q({ familie: familie || '' })).then(function (info) {
      S.info = info;
      S.wg = !!(info.familie && info.familie.wohnform === 'wg');
      render();
    }, function (e) {
      var text = e.code === 'netz' ? t('fehlerNetz') : (e.status === 404 && !e.code ? t('serverFehlt') : (e.code === 'admin' ? t('keinAdmin') : e.message));
      S.meldung = { art: 'err', text: text };
      render();
    });
  }

  function onClick(ev) {
    if (ev.target === S.root && !S.laeuft) { close(); return; }
    var b = ev.target.closest ? ev.target.closest('[data-px]') : null;
    if (!b) return;
    var a = b.getAttribute('data-px');
    if (a === 'schliessen') close();
    else if (a === 'abbrechen') { S.abbruch = true; fortschritt(t('abgebrochen')); }
    else if (a === 'starten') exportieren();
    else if (a === 'teilen') teilen();
    else if (a === 'laden') laden(S.familie);
  }
  function onChange(ev) {
    if (ev.target && ev.target.id === 'px_fam') { S.familie = ev.target.value; laden(S.familie); }
  }

  function close() {
    if (S.laeuft) return;
    if (S.root) S.root.classList.add('hidden');
    freigeben();
    S.ergebnis = null;
    if (typeof S.opts.onClose === 'function') { try { S.opts.onClose(); } catch (e) { /* ignore */ } }
  }

  function open(opts) {
    S.opts = opts || {};
    var cur = (window.PINN_I18N && window.PINN_I18N.current) || 'en';
    S.lang = LANGS.indexOf(cur) !== -1 ? cur : 'en';
    S.wg = !!S.opts.wg;
    S.familie = S.opts.familie || '';
    S.ergebnis = null; S.meldung = null; S.laeuft = false;
    freigeben();
    ensureRoot();
    return laden(S.familie);
  }

  window.PinnExport = { open: open };
})();
