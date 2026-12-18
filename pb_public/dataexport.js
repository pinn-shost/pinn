/* pinn. – Data export (pb_public/dataexport.js)
   ----------------------------------------------------------------------------
   Complete family (or flat share) as a ZIP: all data as JSON + all documents, receipts and images.
   Meant for moving to another NAS, as your own backup or for further processing.

   Loaded by index.html only when needed (Settings → Data → "Export family",
   main admin → Families). Call:  PinnExport.open({ apiFetch, family?, onClose? })
     apiFetch – fetch with sign-in (as in the set-up wizard)
     family   – main admin only: preselected family (option "familie" until 2.0.0)

   The ZIP is built here in the browser – the server only delivers collection by collection and file by file
   (pb_hooks/export.pb.js + pinn-export.js). Files are taken over uncompressed (PDFs and photos
   are already compressed), the JSON data is compressed – where the browser can do it.
   Own texts in German, English, French, Spanish, Italian, Portuguese, Chinese,
   Japanese, Korean, Russian, Dutch, Turkish, Polish and Ukrainian (data-no-i18n / data-no-term).

   Structure of the ZIP:
     pinn-export.json                 description: format, version, family, content, file list
     LIESMICH.txt / README.txt        short explanation
     daten/<sammlung>.json            records per collection (as in PocketBase, without passwords)
     files/<sammlung>/<id>/<datei>  documents, receipts, recipe and pinboard images
     export-errors.txt                only if files could not be read */
(function () {
  'use strict';
  if (window.PinnExport) return;

  var LANGS = ['de', 'en', 'fr', 'es', 'it', 'pt', 'zh', 'ja', 'ko', 'ru', 'nl', 'tr', 'pl', 'uk', 'cs', 'sv', 'da', 'nb', 'fi', 'hu'];
  var T = {};
  T.de = {
    F: 'Familie', FW: 'WG', Fd: 'der Familie', FWd: 'der WG',
    title: '{F} exportieren',
    intro: 'Alle Daten {Fd} als ZIP-Datei – mit Dokumenten, Belegen und Bildern. Zum Beispiel für den Umzug auf ein anderes NAS oder als eigene Sicherung.',
    loading: 'Inhalt wird ermittelt …', error: 'Das hat nicht geklappt.',
    networkError: 'Keine Verbindung zu pinn. – bitte prüfen, ob du im Heimnetz bzw. im VPN bist.',
    serverMissing: 'Auf dem Server fehlen noch export.pb.js und pinn-export.js (pb_hooks).',
    chooseFamily: 'Welche {F}?', contents: 'Das kommt ins ZIP', entries: '{0} Einträge', filesN: '{0} Dateien',
    filesTotal: 'Dateien gesamt', size: 'Größe (ungefähr)',
    notIncluded: 'Nicht enthalten',
    notIncludedText: 'Passwörter, PINs, Zugangsdaten zu iCloud, Google und Home Assistant, angemeldete Geräte und Push-Abos. Auf einem anderen NAS meldet ihr euch einfach neu an. Standortverläufe aus Traccar sind ebenfalls nicht dabei.',
    private: 'Nicht enthalten, weil privat: {0} Kasse(n) ohne dich als Mitglied und {1} „Nur für mich“-Kalender anderer Profile. Einen vollständigen Export – etwa für den Umzug – erstellt der Hauptadmin.',
    complete: 'Vollständiger Export – auch private Kassen und „Nur für mich“-Kalender aller Profile sind enthalten.',
    security: 'Das ZIP enthält Finanzen, Dokumente und Notfallpässe unverschlüsselt. Bitte sicher aufbewahren und nicht per E-Mail verschicken.',
    large: 'Das sind etwa {0}. Auf dem Handy kann das länger dauern – am besten am Computer exportieren und pinn. währenddessen geöffnet lassen.',
    start: 'ZIP erstellen', cancel: 'Abbrechen', close: 'Schließen', again: 'Erneut versuchen',
    stepData: 'Daten: {0}', stepFile: 'Datei {0} von {1}', packing: 'ZIP wird zusammengestellt …',
    keepOpen: 'Bitte pinn. geöffnet lassen, bis der Export fertig ist.',
    done: 'Export fertig ✓', doneText: '{0} Einträge und {1} Dateien · {2}',
    save: 'ZIP speichern', share: 'Teilen oder in „Dateien“ sichern',
    saveTip: 'iPhone/iPad: „Teilen“ → „In Dateien sichern“. Computer: „ZIP speichern“ legt die Datei in den Download-Ordner.',
    missingFiles: '{0} Datei(en) konnten nicht gelesen werden – sie stehen im ZIP in export-errors.txt.',
    cancelled: 'Export abgebrochen.', tooLarge: 'Der Export ist größer als 4 GB – das kann ein ZIP ohne Erweiterung nicht aufnehmen.',
    noAdmin: 'Den Export können nur Admins erstellen.',
    S: {
      families: '{F}', profiles: 'Profile', family_data: 'Kalender, Listen, Rezepte, Mitglieder & Einstellungen', family_areas: 'Kalender, Listen, Rezepte, Mitglieder & Einstellungen',
      recipe_images: 'Rezeptbilder', public_recipes: 'Geteilte Rezepte', tasks: 'Aufgaben',
      household_history: 'Haushalt-Verlauf', funds: 'Kassen, Depots & Verträge', expenses: 'Buchungen',
      finance_documents: 'Vertragsdokumente', documents: 'Dokumente', pinnwand_bilder: 'Pinnwand-Bilder',
      calendars: 'Eigene Kalender', calendar_events: 'Termine', waste_calendars: 'Müllkalender',
      ortung: 'Orte & Ortung', residence: 'Zuhause', smarthome_credentials: 'Smarthome',
      dashboard_backgrounds: 'Dashboard', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'LIESMICH.txt',
    readme: [
      'pinn. – Datenexport',
      '',
      '{F}: {0}',
      'Erstellt: {1} von {2} (pinn. {3})',
      '',
      'Inhalt:',
      '  pinn-export.json  Beschreibung des Exports (Format, Inhalt, Dateiliste)',
      '  data/             alle Datensätze je Sammlung als JSON (wie in PocketBase)',
      '  files/            Dokumente, Belege und Bilder: files/<Sammlung>/<Datensatz-ID>/<Datei>',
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
    title: 'Export {F}',
    intro: 'All data {Fd} as a ZIP file – including documents, receipts and pictures. For example to move to another NAS or as your own backup.',
    loading: 'Checking contents …', error: 'That didn\u2019t work.',
    networkError: 'No connection to pinn. – please check that you are on your home network or VPN.',
    serverMissing: 'export.pb.js and pinn-export.js (pb_hooks) are still missing on the server.',
    chooseFamily: 'Which {F}?', contents: 'What goes into the ZIP', entries: '{0} entries', filesN: '{0} files',
    filesTotal: 'Files in total', size: 'Size (approx.)',
    notIncluded: 'Not included',
    notIncludedText: 'Passwords, PINs, access data for iCloud, Google and Home Assistant, signed-in devices and push subscriptions. On another NAS you simply sign in again. Location history from Traccar is not included either.',
    private: 'Not included because private: {0} fund(s) you are not a member of and {1} \u201cJust for me\u201d calendar(s) of other profiles. A complete export – e.g. for moving – is created by the main admin.',
    complete: 'Complete export – private funds and \u201cJust for me\u201d calendars of all profiles are included.',
    security: 'The ZIP contains finances, documents and emergency cards unencrypted. Please keep it safe and don\u2019t send it by email.',
    large: 'That is about {0}. On a phone this can take a while – better export on a computer and keep pinn. open meanwhile.',
    start: 'Create ZIP', cancel: 'Cancel', close: 'Close', again: 'Try again',
    stepData: 'Data: {0}', stepFile: 'File {0} of {1}', packing: 'Putting the ZIP together …',
    keepOpen: 'Please keep pinn. open until the export is finished.',
    done: 'Export finished ✓', doneText: '{0} entries and {1} files · {2}',
    save: 'Save ZIP', share: 'Share or save to Files',
    saveTip: 'iPhone/iPad: \u201cShare\u201d → \u201cSave to Files\u201d. Computer: \u201cSave ZIP\u201d puts the file in your downloads folder.',
    missingFiles: '{0} file(s) could not be read – they are listed in export-errors.txt inside the ZIP.',
    cancelled: 'Export cancelled.', tooLarge: 'The export is larger than 4 GB – a plain ZIP cannot hold that.',
    noAdmin: 'Only admins can create the export.',
    S: {
      families: '{F}', profiles: 'Profiles', family_data: 'Calendar, lists, recipes, members & settings', family_areas: 'Calendar, lists, recipes, members & settings',
      recipe_images: 'Recipe pictures', public_recipes: 'Shared recipes', tasks: 'Tasks',
      household_history: 'Household history', funds: 'Funds, depots & contracts', expenses: 'Transactions',
      finance_documents: 'Contract documents', documents: 'Documents', pinnwand_bilder: 'Board pictures',
      calendars: 'Own calendars', calendar_events: 'Events', waste_calendars: 'Waste calendar',
      ortung: 'Places & location', residence: 'Home', smarthome_credentials: 'Smart home',
      dashboard_backgrounds: 'Dashboard', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'README.txt',
    readme: [
      'pinn. – data export',
      '',
      '{F}: {0}',
      'Created: {1} by {2} (pinn. {3})',
      '',
      'Contents:',
      '  pinn-export.json  description of the export (format, contents, file list)',
      '  data/             all records per collection as JSON (as stored in PocketBase)',
      '  files/            documents, receipts and pictures: files/<collection>/<record id>/<file>',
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
    title: 'Exporter la {F}',
    intro: 'Toutes les données {Fd} dans un fichier ZIP – avec documents, justificatifs et images. Par exemple pour déménager sur un autre NAS ou comme sauvegarde personnelle.',
    loading: 'Analyse du contenu …', error: 'Cela n\u2019a pas fonctionné.',
    networkError: 'Pas de connexion à pinn. – vérifie que tu es sur le réseau domestique ou le VPN.',
    serverMissing: 'export.pb.js et pinn-export.js (pb_hooks) manquent encore sur le serveur.',
    chooseFamily: 'Quelle {F} ?', contents: 'Contenu du ZIP', entries: '{0} entrées', filesN: '{0} fichiers',
    filesTotal: 'Fichiers au total', size: 'Taille (env.)',
    notIncluded: 'Non inclus',
    notIncludedText: 'Mots de passe, codes PIN, accès iCloud, Google et Home Assistant, appareils connectés et abonnements push. Sur un autre NAS, il suffit de se reconnecter. L\u2019historique de localisation de Traccar n\u2019est pas inclus non plus.',
    private: 'Non inclus car privé : {0} caisse(s) dont tu n\u2019es pas membre et {1} calendrier(s) « Pour moi » d\u2019autres profils. Un export complet – p. ex. pour un déménagement – est créé par l\u2019admin principal.',
    complete: 'Export complet – les caisses privées et les calendriers « Pour moi » de tous les profils sont inclus.',
    security: 'Le ZIP contient finances, documents et fiches d\u2019urgence en clair. Conserve-le en lieu sûr et ne l\u2019envoie pas par e-mail.',
    large: 'Cela représente environ {0}. Sur un téléphone, cela peut prendre du temps – mieux vaut exporter depuis un ordinateur en laissant pinn. ouvert.',
    start: 'Créer le ZIP', cancel: 'Annuler', close: 'Fermer', again: 'Réessayer',
    stepData: 'Données : {0}', stepFile: 'Fichier {0} sur {1}', packing: 'Assemblage du ZIP …',
    keepOpen: 'Laisse pinn. ouvert jusqu\u2019à la fin de l\u2019export.',
    done: 'Export terminé ✓', doneText: '{0} entrées et {1} fichiers · {2}',
    save: 'Enregistrer le ZIP', share: 'Partager ou enregistrer dans Fichiers',
    saveTip: 'iPhone/iPad : « Partager » → « Enregistrer dans Fichiers ». Ordinateur : « Enregistrer le ZIP » place le fichier dans les téléchargements.',
    missingFiles: '{0} fichier(s) n\u2019ont pas pu être lus – ils sont listés dans export-errors.txt dans le ZIP.',
    cancelled: 'Export annulé.', tooLarge: 'L\u2019export dépasse 4 Go – un ZIP standard ne peut pas le contenir.',
    noAdmin: 'Seuls les admins peuvent créer l\u2019export.',
    S: {
      families: '{F}', profiles: 'Profils', family_data: 'Calendrier, listes, recettes, membres et réglages', family_areas: 'Calendrier, listes, recettes, membres et réglages',
      recipe_images: 'Images de recettes', public_recipes: 'Recettes partagées', tasks: 'Tâches',
      household_history: 'Historique du ménage', funds: 'Caisses, dépôts et contrats', expenses: 'Opérations',
      finance_documents: 'Documents de contrats', documents: 'Documents', pinnwand_bilder: 'Images du tableau',
      calendars: 'Calendriers personnels', calendar_events: 'Rendez-vous', waste_calendars: 'Calendrier des déchets',
      ortung: 'Lieux et localisation', residence: 'Domicile', smarthome_credentials: 'Maison connectée',
      dashboard_backgrounds: 'Tableau de bord', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'LISEZMOI.txt',
    readme: [
      'pinn. – export des données',
      '',
      '{F} : {0}',
      'Créé le : {1} par {2} (pinn. {3})',
      '',
      'Contenu :',
      '  pinn-export.json  description de l\u2019export (format, contenu, liste des fichiers)',
      '  data/             tous les enregistrements par collection en JSON (comme dans PocketBase)',
      '  files/            documents, justificatifs et images : files/<collection>/<ID>/<fichier>',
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
    title: 'Exportar {F}',
    intro: 'Todos los datos {Fd} en un archivo ZIP – con documentos, recibos e imágenes. Por ejemplo para mudarse a otro NAS o como copia de seguridad propia.',
    loading: 'Comprobando el contenido …', error: 'No ha funcionado.',
    networkError: 'Sin conexión con pinn. – comprueba que estás en la red de casa o en la VPN.',
    serverMissing: 'Todavía faltan export.pb.js y pinn-export.js (pb_hooks) en el servidor.',
    chooseFamily: '¿Qué {F}?', contents: 'Esto entra en el ZIP', entries: '{0} entradas', filesN: '{0} archivos',
    filesTotal: 'Archivos en total', size: 'Tamaño (aprox.)',
    notIncluded: 'No incluido',
    notIncludedText: 'Contraseñas, PIN, accesos a iCloud, Google y Home Assistant, dispositivos conectados y suscripciones push. En otro NAS basta con volver a iniciar sesión. El historial de ubicación de Traccar tampoco se incluye.',
    private: 'No incluido por ser privado: {0} caja(s) de las que no eres miembro y {1} calendario(s) «Solo para mí» de otros perfiles. Una exportación completa – p. ej. para una mudanza – la crea el administrador principal.',
    complete: 'Exportación completa – incluye las cajas privadas y los calendarios «Solo para mí» de todos los perfiles.',
    security: 'El ZIP contiene finanzas, documentos y fichas de emergencia sin cifrar. Guárdalo en un lugar seguro y no lo envíes por correo.',
    large: 'Son unos {0}. En el móvil puede tardar – mejor exporta desde un ordenador y deja pinn. abierto mientras tanto.',
    start: 'Crear ZIP', cancel: 'Cancelar', close: 'Cerrar', again: 'Reintentar',
    stepData: 'Datos: {0}', stepFile: 'Archivo {0} de {1}', packing: 'Montando el ZIP …',
    keepOpen: 'Deja pinn. abierto hasta que termine la exportación.',
    done: 'Exportación lista ✓', doneText: '{0} entradas y {1} archivos · {2}',
    save: 'Guardar ZIP', share: 'Compartir o guardar en Archivos',
    saveTip: 'iPhone/iPad: «Compartir» → «Guardar en Archivos». Ordenador: «Guardar ZIP» lo deja en la carpeta de descargas.',
    missingFiles: 'No se pudieron leer {0} archivo(s) – aparecen en export-errors.txt dentro del ZIP.',
    cancelled: 'Exportación cancelada.', tooLarge: 'La exportación supera 4 GB – un ZIP normal no puede contenerla.',
    noAdmin: 'Solo los administradores pueden crear la exportación.',
    S: {
      families: '{F}', profiles: 'Perfiles', family_data: 'Calendario, listas, recetas, miembros y ajustes', family_areas: 'Calendario, listas, recetas, miembros y ajustes',
      recipe_images: 'Imágenes de recetas', public_recipes: 'Recetas compartidas', tasks: 'Tareas',
      household_history: 'Historial del hogar', funds: 'Cajas, depósitos y contratos', expenses: 'Movimientos',
      finance_documents: 'Documentos de contratos', documents: 'Documentos', pinnwand_bilder: 'Imágenes del tablón',
      calendars: 'Calendarios propios', calendar_events: 'Citas', waste_calendars: 'Calendario de basura',
      ortung: 'Lugares y ubicación', residence: 'Casa', smarthome_credentials: 'Hogar inteligente',
      dashboard_backgrounds: 'Panel', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'LEEME.txt',
    readme: [
      'pinn. – exportación de datos',
      '',
      '{F}: {0}',
      'Creado: {1} por {2} (pinn. {3})',
      '',
      'Contenido:',
      '  pinn-export.json  descripción de la exportación (formato, contenido, lista de archivos)',
      '  data/             todos los registros por colección en JSON (como en PocketBase)',
      '  files/            documentos, recibos e imágenes: files/<colección>/<ID>/<archivo>',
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
    title: 'Esporta {F}',
    intro: 'Tutti i dati {Fd} in un file ZIP, con documenti, ricevute e immagini. Ad esempio per passare a un altro NAS o come backup personale.',
    loading: 'Controllo del contenuto …',
    error: 'Non ha funzionato.',
    networkError: 'Nessuna connessione a pinn.: controlla di essere nella rete di casa o in VPN.',
    serverMissing: 'Sul server mancano ancora export.pb.js e pinn-export.js (pb_hooks).',
    chooseFamily: 'Quale {F}?',
    contents: 'Cosa entra nello ZIP',
    entries: '{0} voci',
    filesN: '{0} file',
    filesTotal: 'File in totale',
    size: 'Dimensione (circa)',
    notIncluded: 'Non incluso',
    notIncludedText: 'Password, PIN, dati di accesso a iCloud, Google e Home Assistant, dispositivi connessi e iscrizioni push. Su un altro NAS basta accedere di nuovo. Neanche la cronologia delle posizioni di Traccar è inclusa.',
    private: 'Non incluso perché privato: {0} cassa/e di cui non sei membro e {1} calendario/i «Solo per me» di altri profili. Un’esportazione completa – ad esempio per un trasloco – la crea l’amministratore principale.',
    complete: 'Esportazione completa: sono incluse anche le casse private e i calendari «Solo per me» di tutti i profili.',
    security: 'Lo ZIP contiene finanze, documenti e schede di emergenza non cifrati. Conservalo in un posto sicuro e non inviarlo per e-mail.',
    large: 'Sono circa {0}. Sul telefono può richiedere tempo: meglio esportare da un computer lasciando pinn. aperto.',
    start: 'Crea ZIP',
    cancel: 'Annulla',
    close: 'Chiudi',
    again: 'Riprova',
    stepData: 'Dati: {0}',
    stepFile: 'File {0} di {1}',
    packing: 'Creazione dello ZIP …',
    keepOpen: 'Lascia pinn. aperto finché l’esportazione non è finita.',
    done: 'Esportazione completata ✓',
    doneText: '{0} voci e {1} file · {2}',
    save: 'Salva ZIP',
    share: 'Condividi o salva in File',
    saveTip: 'iPhone/iPad: «Condividi» → «Salva su File». Computer: «Salva ZIP» mette il file nella cartella dei download.',
    missingFiles: 'Non è stato possibile leggere {0} file: sono elencati in export-errors.txt nello ZIP.',
    cancelled: 'Esportazione annullata.',
    tooLarge: 'L’esportazione supera i 4 GB: uno ZIP normale non può contenerla.',
    noAdmin: 'Solo gli amministratori possono creare l’esportazione.',
    S: {
      families: '{F}',
      profiles: 'Profili',
      family_data: 'Calendario, liste, ricette, membri e impostazioni', family_areas: 'Calendario, liste, ricette, membri e impostazioni',
      recipe_images: 'Immagini delle ricette',
      public_recipes: 'Ricette condivise',
      tasks: 'Attività',
      household_history: 'Cronologia della casa',
      funds: 'Casse, depositi e contratti',
      expenses: 'Movimenti',
      finance_documents: 'Documenti dei contratti',
      documents: 'Documenti',
      pinnwand_bilder: 'Immagini della bacheca',
      calendars: 'Calendari propri',
      calendar_events: 'Eventi',
      waste_calendars: 'Calendario dei rifiuti',
      ortung: 'Luoghi e posizione',
      residence: 'Casa',
      smarthome_credentials: 'Smart home',
      dashboard_backgrounds: 'Dashboard',
      apple_credentials: 'iCloud',
      google_credentials: 'Google',
    },
    readmeName: 'LEGGIMI.txt',
    readme: [
      'pinn. – esportazione dei dati',
      '',
      '{F}: {0}',
      'Creato: {1} da {2} (pinn. {3})',
      '',
      'Contenuto:',
      '  pinn-export.json  descrizione dell’esportazione (formato, contenuto, elenco dei file)',
      '  data/             tutti i record per raccolta in JSON (come in PocketBase)',
      '  files/            documenti, ricevute e immagini: files/<raccolta>/<ID>/<file>',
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
    title: 'Exportar {F}',
    intro: 'Todos os dados {Fd} em um arquivo ZIP – com documentos, comprovantes e imagens. Por exemplo, para mudar para outro NAS ou como backup próprio.',
    loading: 'Verificando o conteúdo …',
    error: 'Não deu certo.',
    networkError: 'Sem conexão com o pinn. – verifique se você está na rede de casa ou na VPN.',
    serverMissing: 'Ainda faltam export.pb.js e pinn-export.js (pb_hooks) no servidor.',
    chooseFamily: 'Qual {F}?',
    contents: 'O que entra no ZIP',
    entries: '{0} entradas',
    filesN: '{0} arquivos',
    filesTotal: 'Arquivos no total',
    size: 'Tamanho (aprox.)',
    notIncluded: 'Não incluído',
    notIncludedText: 'Senhas, PINs, dados de acesso ao iCloud, Google e Home Assistant, aparelhos conectados e assinaturas de push. Em outro NAS é só entrar de novo. O histórico de localização do Traccar também não está incluído.',
    private: 'Não incluído por ser privado: {0} caixa(s) da(s) qual(is) você não é membro e {1} calendário(s) “Só para mim” de outros perfis. Uma exportação completa – por exemplo, para uma mudança – é feita pelo administrador principal.',
    complete: 'Exportação completa – inclui também as caixas privadas e os calendários “Só para mim” de todos os perfis.',
    security: 'O ZIP contém finanças, documentos e fichas de emergência sem criptografia. Guarde-o em lugar seguro e não o envie por e-mail.',
    large: 'São cerca de {0}. No celular pode demorar – o melhor é exportar no computador e deixar o pinn. aberto.',
    start: 'Criar ZIP',
    cancel: 'Cancelar',
    close: 'Fechar',
    again: 'Tentar de novo',
    stepData: 'Dados: {0}',
    stepFile: 'Arquivo {0} de {1}',
    packing: 'Montando o ZIP …',
    keepOpen: 'Deixe o pinn. aberto até a exportação terminar.',
    done: 'Exportação concluída ✓',
    doneText: '{0} entradas e {1} arquivos · {2}',
    save: 'Salvar ZIP',
    share: 'Compartilhar ou salvar em Arquivos',
    saveTip: 'iPhone/iPad: “Compartilhar” → “Salvar em Arquivos”. Computador: “Salvar ZIP” coloca o arquivo na pasta de downloads.',
    missingFiles: '{0} arquivo(s) não puderam ser lidos – eles estão listados em export-errors.txt dentro do ZIP.',
    cancelled: 'Exportação cancelada.',
    tooLarge: 'A exportação é maior que 4 GB – um ZIP comum não consegue contê-la.',
    noAdmin: 'Só administradores podem criar a exportação.',
    S: {
      families: '{F}',
      profiles: 'Perfis',
      family_data: 'Calendário, listas, receitas, membros e ajustes', family_areas: 'Calendário, listas, receitas, membros e ajustes',
      recipe_images: 'Imagens de receitas',
      public_recipes: 'Receitas compartilhadas',
      tasks: 'Tarefas',
      household_history: 'Histórico da casa',
      funds: 'Caixas, carteiras e contratos',
      expenses: 'Lançamentos',
      finance_documents: 'Documentos de contratos',
      documents: 'Documentos',
      pinnwand_bilder: 'Imagens do mural',
      calendars: 'Calendários próprios',
      calendar_events: 'Compromissos',
      waste_calendars: 'Calendário do lixo',
      ortung: 'Locais e localização',
      residence: 'Casa',
      smarthome_credentials: 'Casa inteligente',
      dashboard_backgrounds: 'Painel',
      apple_credentials: 'iCloud',
      google_credentials: 'Google',
    },
    readmeName: 'LEIAME.txt',
    readme: [
      'pinn. – exportação de dados',
      '',
      '{F}: {0}',
      'Criado: {1} por {2} (pinn. {3})',
      '',
      'Conteúdo:',
      '  pinn-export.json  descrição da exportação (formato, conteúdo, lista de arquivos)',
      '  data/             todos os registros por coleção em JSON (como no PocketBase)',
      '  files/            documentos, comprovantes e imagens: files/<coleção>/<ID>/<arquivo>',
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
    title: '导出{F}',
    intro: '将{Fd}的全部数据导出为一个 ZIP 文件——包含文档、凭证和图片。例如用于迁移到另一台 NAS，或作为你自己的备份。',
    loading: '正在检查内容 …',
    error: '没成功。',
    networkError: '没有连接到 pinn.——请检查你是否在家庭网络或 VPN 中。',
    serverMissing: '服务器上仍缺少 export.pb.js 和 pinn-export.js（pb_hooks）。',
    chooseFamily: '哪个{F}？',
    contents: 'ZIP 中包含的内容',
    entries: '{0} 条记录',
    filesN: '{0} 个文件',
    filesTotal: '文件总数',
    size: '大小（约）',
    notIncluded: '不包含',
    notIncludedText: '密码、PIN、iCloud、Google 和 Home Assistant 的访问数据、已登录的设备和推送订阅。在另一台 NAS 上重新登录即可。Traccar 的位置历史也不包含在内。',
    private: '因为属于私人内容而不包含：{0} 个你不是成员的资金池，以及其他个人资料的 {1} 个“仅限我自己”日历。完整导出——例如用于搬迁——由主管理员创建。',
    complete: '完整导出——所有个人资料的私人资金池和“仅限我自己”日历也包含在内。',
    security: '该 ZIP 以未加密形式包含财务、文档和急救卡。请妥善保管，不要通过电子邮件发送。',
    large: '大约 {0}。在手机上可能需要较长时间——最好在电脑上导出，并在此期间保持 pinn. 打开。',
    start: '创建 ZIP',
    cancel: '取消',
    close: '关闭',
    again: '重试',
    stepData: '数据：{0}',
    stepFile: '第 {0} 个文件，共 {1} 个',
    packing: '正在打包 ZIP …',
    keepOpen: '导出完成前，请保持 pinn. 打开。',
    done: '导出完成 ✓',
    doneText: '{0} 条记录和 {1} 个文件 · {2}',
    save: '保存 ZIP',
    share: '分享或存储到“文件”',
    saveTip: 'iPhone/iPad：“分享”→“存储到文件”。电脑：“保存 ZIP”会把文件放到下载文件夹。',
    missingFiles: '有 {0} 个文件无法读取——它们列在 ZIP 内的 export-errors.txt 中。',
    cancelled: '导出已取消。',
    tooLarge: '导出内容超过 4 GB——普通 ZIP 无法容纳。',
    noAdmin: '只有管理员可以创建导出。',
    S: {
      families: '{F}',
      profiles: '个人资料',
      family_data: '日历、清单、食谱、成员与设置', family_areas: '日历、清单、食谱、成员与设置',
      recipe_images: '食谱图片',
      public_recipes: '共享食谱',
      tasks: '任务',
      household_history: '家务历史',
      funds: '资金池、投资账户与合同',
      expenses: '账目',
      finance_documents: '合同文档',
      documents: '文档',
      pinnwand_bilder: '留言板图片',
      calendars: '自己的日历',
      calendar_events: '日程',
      waste_calendars: '垃圾回收日历',
      ortung: '地点与定位',
      residence: '家',
      smarthome_credentials: '智能家居',
      dashboard_backgrounds: '看板',
      apple_credentials: 'iCloud',
      google_credentials: 'Google',
    },
    readmeName: '说明.txt',
    readme: [
      'pinn. – 数据导出',
      '',
      '{F}：{0}',
      '创建时间：{1}，创建者：{2}（pinn. {3}）',
      '',
      '内容：',
      '  pinn-export.json  导出说明（格式、内容、文件列表）',
      '  data/             每个集合的所有记录，JSON 格式（与 PocketBase 中一致）',
      '  files/            文档、凭证和图片：files/<集合>/<记录ID>/<文件>',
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
    title: '{F}をエクスポート',
    intro: '{Fd}のすべてのデータを1つの ZIP ファイルにまとめます。書類、領収書、画像も含みます。別の NAS への引っ越しや、自分用のバックアップなどに。',
    loading: '内容を確認中 …',
    error: 'うまくいきませんでした。',
    networkError: 'pinn. に接続できません。自宅のネットワークまたは VPN につながっているか確認してください。',
    serverMissing: 'サーバーに export.pb.js と pinn-export.js（pb_hooks）がまだありません。',
    chooseFamily: 'どの{F}ですか？',
    contents: 'ZIP に含まれるもの',
    entries: '{0}件',
    filesN: '{0}ファイル',
    filesTotal: 'ファイルの合計',
    size: 'サイズ（約）',
    notIncluded: '含まれないもの',
    notIncludedText: 'パスワード、PIN、iCloud・Google・Home Assistant のアクセス情報、ログイン中の端末、プッシュ通知の登録。別の NAS では、もう一度サインインするだけです。Traccar の位置履歴も含まれません。',
    private: 'プライベートなため含まれないもの：あなたがメンバーでない共有の財布 {0} 件と、ほかのプロフィールの「自分だけ」のカレンダー {1} 件。引っ越し用などの完全なエクスポートは、メイン管理者が作成します。',
    complete: '完全なエクスポート – すべてのプロフィールのプライベートな財布と「自分だけ」のカレンダーも含みます。',
    security: 'この ZIP には家計、書類、緊急カードが暗号化されずに入っています。大切に保管し、メールで送らないでください。',
    large: '約 {0} です。スマートフォンでは時間がかかることがあります。パソコンでエクスポートし、その間 pinn. を開いたままにするのがおすすめです。',
    start: 'ZIP を作成',
    cancel: 'キャンセル',
    close: '閉じる',
    again: 'もう一度',
    stepData: 'データ：{0}',
    stepFile: 'ファイル {0} / {1}',
    packing: 'ZIP をまとめています …',
    keepOpen: 'エクスポートが終わるまで pinn. を開いたままにしてください。',
    done: 'エクスポート完了 ✓',
    doneText: '{0}件と{1}ファイル · {2}',
    save: 'ZIP を保存',
    share: '共有または「ファイル」に保存',
    saveTip: 'iPhone/iPad：「共有」→「ファイルに保存」。パソコン：「ZIP を保存」でダウンロードフォルダに保存されます。',
    missingFiles: '{0}個のファイルを読み込めませんでした。ZIP 内の export-errors.txt に一覧があります。',
    cancelled: 'エクスポートをキャンセルしました。',
    tooLarge: 'エクスポートが 4 GB を超えています。通常の ZIP には収まりません。',
    noAdmin: 'エクスポートを作成できるのは管理者だけです。',
    S: {
      families: '{F}',
      profiles: 'プロフィール',
      family_data: 'カレンダー、リスト、レシピ、メンバー、設定', family_areas: 'カレンダー、リスト、レシピ、メンバー、設定',
      recipe_images: 'レシピの画像',
      public_recipes: '共有レシピ',
      tasks: 'タスク',
      household_history: '家事の履歴',
      funds: '財布、証券口座、契約',
      expenses: '取引',
      finance_documents: '契約書類',
      documents: '書類',
      pinnwand_bilder: '掲示板の画像',
      calendars: '自分のカレンダー',
      calendar_events: '予定',
      waste_calendars: 'ごみ収集カレンダー',
      ortung: '場所と位置情報',
      residence: '住まい',
      smarthome_credentials: 'スマートホーム',
      dashboard_backgrounds: 'ダッシュボード',
      apple_credentials: 'iCloud',
      google_credentials: 'Google',
    },
    readmeName: 'はじめにお読みください.txt',
    readme: [
      'pinn. – データのエクスポート',
      '',
      '{F}：{0}',
      '作成：{1}、作成者：{2}（pinn. {3}）',
      '',
      '内容：',
      '  pinn-export.json  エクスポートの説明（形式、内容、ファイル一覧）',
      '  data/             コレクションごとの全レコード（JSON、PocketBase と同じ形式）',
      '  files/            書類、領収書、画像：files/<コレクション>/<レコードID>/<ファイル>',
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
    title: 'Экспорт данных {Fd}',
    intro: 'Все данные {Fd} одним ZIP-файлом – вместе с документами, чеками и изображениями. Например, для переезда на другой NAS или как собственная резервная копия.',
    loading: 'Проверка содержимого …', error: 'Не получилось.',
    networkError: 'Нет связи с pinn. – пожалуйста, проверьте, что вы в домашней сети или в VPN.',
    serverMissing: 'На сервере ещё нет export.pb.js и pinn-export.js (pb_hooks).',
    chooseFamily: 'Какая {F}?', contents: 'Что попадёт в ZIP', entries: 'записей: {0}', filesN: 'файлов: {0}',
    filesTotal: 'Файлов всего', size: 'Размер (примерно)',
    notIncluded: 'Не включено',
    notIncludedText: 'Пароли, PIN-коды, данные доступа к iCloud, Google и Home Assistant, устройства с выполненным входом и push-подписки. На другом NAS вы просто войдёте снова. История местоположений из Traccar тоже не включена.',
    private: 'Не включено, так как это личное: касс, в которых вы не участвуете – {0}, календарей «Только для меня» других профилей – {1}. Полный экспорт – например, для переезда – создаёт главный администратор.',
    complete: 'Полный экспорт – личные кассы и календари «Только для меня» всех профилей включены.',
    security: 'ZIP содержит финансы, документы и экстренные карты в незашифрованном виде. Пожалуйста, храните его надёжно и не отправляйте по email.',
    large: 'Это примерно {0}. На телефоне это может занять время – лучше экспортировать на компьютере и всё это время держать pinn. открытым.',
    start: 'Создать ZIP', cancel: 'Отмена', close: 'Закрыть', again: 'Попробовать снова',
    stepData: 'Данные: {0}', stepFile: 'Файл {0} из {1}', packing: 'Сборка ZIP …',
    keepOpen: 'Пожалуйста, держите pinn. открытым, пока экспорт не завершится.',
    done: 'Экспорт завершён ✓', doneText: 'Записей: {0}, файлов: {1} · {2}',
    save: 'Сохранить ZIP', share: 'Поделиться или сохранить в «Файлы»',
    saveTip: 'iPhone/iPad: «Поделиться» → «Сохранить в «Файлы»». Компьютер: «Сохранить ZIP» помещает файл в папку загрузок.',
    missingFiles: 'Не удалось прочитать файлов: {0} – они перечислены в export-errors.txt внутри ZIP.',
    cancelled: 'Экспорт отменён.', tooLarge: 'Экспорт больше 4 ГБ – обычный ZIP столько не вмещает.',
    noAdmin: 'Создавать экспорт могут только администраторы.',
    S: {
      families: '{F}', profiles: 'Профили', family_data: 'Календарь, списки, рецепты, участники и настройки', family_areas: 'Календарь, списки, рецепты, участники и настройки',
      recipe_images: 'Изображения рецептов', public_recipes: 'Общие рецепты', tasks: 'Задачи',
      household_history: 'История хозяйства', funds: 'Кассы, депо и договоры', expenses: 'Операции',
      finance_documents: 'Документы договоров', documents: 'Документы', pinnwand_bilder: 'Изображения доски',
      calendars: 'Свои календари', calendar_events: 'События', waste_calendars: 'Календарь вывоза мусора',
      ortung: 'Места и геолокация', residence: 'Дом', smarthome_credentials: 'Умный дом',
      dashboard_backgrounds: 'Панель', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'README.txt',
    readme: [
      'pinn. – экспорт данных',
      '',
      'Название: {0}',
      'Создан: {1}, автор: {2} (pinn. {3})',
      '',
      'Содержимое:',
      '  pinn-export.json  описание экспорта (формат, содержимое, список файлов)',
      '  data/             все записи по коллекциям в JSON (как хранятся в PocketBase)',
      '  files/            документы, чеки и изображения: files/<коллекция>/<ID записи>/<файл>',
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
    title: '{F} 내보내기',
    intro: '{Fd}의 모든 데이터를 ZIP 파일 하나로 – 문서, 영수증, 사진까지 포함해요. 다른 NAS로 옮기거나 개인 백업용으로 쓸 수 있어요.',
    loading: '내용 확인 중 …',
    error: '잘 되지 않았어요.',
    networkError: 'pinn.에 연결할 수 없어요. 집 네트워크나 VPN에 연결되어 있는지 확인하세요.',
    serverMissing: '서버에 export.pb.js와 pinn-export.js(pb_hooks)가 아직 없어요.',
    chooseFamily: '어떤 {F}인가요?',
    contents: 'ZIP에 들어가는 것',
    entries: '항목 {0}개',
    filesN: '파일 {0}개',
    filesTotal: '전체 파일',
    size: '크기(약)',
    notIncluded: '포함되지 않는 것',
    notIncludedText: '비밀번호, PIN, iCloud·Google·Home Assistant 접속 정보, 로그인된 기기, 푸시 구독. 다른 NAS에서는 다시 로그인하면 돼요. Traccar 위치 기록도 포함되지 않아요.',
    private: '개인 정보라 포함되지 않음: 내가 멤버가 아닌 자금 {0}개와 다른 프로필의 “나만 보기” 캘린더 {1}개. 이사용 등 전체 내보내기는 메인 관리자가 만들어요.',
    complete: '전체 내보내기 – 모든 프로필의 개인 자금과 “나만 보기” 캘린더도 포함돼요.',
    security: '이 ZIP에는 재정, 문서, 응급 카드가 암호화되지 않은 상태로 들어 있어요. 안전하게 보관하고 이메일로 보내지 마세요.',
    large: '약 {0}이에요. 휴대폰에서는 시간이 걸릴 수 있어요 – 컴퓨터에서 내보내고 그동안 pinn.을 열어 두는 게 좋아요.',
    start: 'ZIP 만들기',
    cancel: '취소',
    close: '닫기',
    again: '다시 시도',
    stepData: '데이터: {0}',
    stepFile: '파일 {1}개 중 {0}번째',
    packing: 'ZIP으로 묶는 중 …',
    keepOpen: '내보내기가 끝날 때까지 pinn.을 열어 두세요.',
    done: '내보내기 완료 ✓',
    doneText: '항목 {0}개, 파일 {1}개 · {2}',
    save: 'ZIP 저장',
    share: '공유 또는 “파일”에 저장',
    saveTip: 'iPhone/iPad: “공유” → “파일에 저장”. 컴퓨터: “ZIP 저장”을 누르면 다운로드 폴더에 저장돼요.',
    missingFiles: '파일 {0}개를 읽을 수 없었어요 – ZIP 안의 export-errors.txt에 목록이 있어요.',
    cancelled: '내보내기가 취소됐어요.',
    tooLarge: '내보내기가 4 GB보다 커요 – 일반 ZIP에는 담을 수 없어요.',
    noAdmin: '관리자만 내보내기를 만들 수 있어요.',
    S: {
      families: '{F}',
      profiles: '프로필',
      family_data: '캘린더, 목록, 레시피, 구성원, 설정', family_areas: '캘린더, 목록, 레시피, 구성원, 설정',
      recipe_images: '레시피 사진',
      public_recipes: '공유 레시피',
      tasks: '할 일',
      household_history: '집안일 기록',
      funds: '자금, 증권 계좌, 계약',
      expenses: '거래 내역',
      finance_documents: '계약 문서',
      documents: '문서',
      pinnwand_bilder: '게시판 사진',
      calendars: '내 캘린더',
      calendar_events: '일정',
      waste_calendars: '쓰레기 수거 캘린더',
      ortung: '장소와 위치',
      residence: '우리 집',
      smarthome_credentials: '스마트홈',
      dashboard_backgrounds: '대시보드',
      apple_credentials: 'iCloud',
      google_credentials: 'Google',
    },
    readmeName: '읽어보세요.txt',
    readme: [
      'pinn. – 데이터 내보내기',
      '',
      '{F}: {0}',
      '생성: {1}, 만든 사람: {2} (pinn. {3})',
      '',
      '내용:',
      '  pinn-export.json  내보내기 설명(형식, 내용, 파일 목록)',
      '  data/             컬렉션별 모든 레코드(JSON, PocketBase에 저장된 그대로)',
      '  files/            문서, 영수증, 사진: files/<컬렉션>/<레코드 ID>/<파일>',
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
    title: 'Gegevens {Fd} exporteren',
    intro: 'Alle gegevens {Fd} als ZIP-bestand – inclusief documenten, bonnetjes en afbeeldingen. Bijvoorbeeld voor de verhuizing naar een andere NAS of als eigen back-up.',
    loading: 'Inhoud controleren …', error: 'Dat is niet gelukt.',
    networkError: 'Geen verbinding met pinn. – controleer of je op je thuisnetwerk of via de VPN verbonden bent.',
    serverMissing: 'Op de server ontbreken nog export.pb.js en pinn-export.js (pb_hooks).',
    chooseFamily: 'Kies een {F}', contents: 'Dit komt in de ZIP', entries: '{0} items', filesN: '{0} bestanden',
    filesTotal: 'Bestanden in totaal', size: 'Grootte (ongeveer)',
    notIncluded: 'Niet inbegrepen',
    notIncludedText: 'Wachtwoorden, pincodes, toegangsgegevens voor iCloud, Google en Home Assistant, ingelogde apparaten en pushabonnementen. Op een andere NAS log je gewoon opnieuw in. De locatiegeschiedenis uit Traccar is ook niet inbegrepen.',
    private: 'Niet inbegrepen omdat privé: {0} kas(sen) waarvan je geen lid bent en {1} agenda(’s) “Alleen voor mij” van andere profielen. Een volledige export – bijv. voor een verhuizing – maakt de hoofdbeheerder.',
    complete: 'Volledige export – privékassen en agenda’s “Alleen voor mij” van alle profielen zijn inbegrepen.',
    security: 'De ZIP bevat financiën, documenten en noodpassen onversleuteld. Bewaar hem veilig en verstuur hem niet per e-mail.',
    large: 'Dat is ongeveer {0}. Op een telefoon kan dit even duren – exporteer liever op een computer en laat pinn. ondertussen open staan.',
    start: 'ZIP maken', cancel: 'Annuleren', close: 'Sluiten', again: 'Opnieuw proberen',
    stepData: 'Gegevens: {0}', stepFile: 'Bestand {0} van {1}', packing: 'ZIP samenstellen …',
    keepOpen: 'Laat pinn. open staan tot de export klaar is.',
    done: 'Export klaar ✓', doneText: '{0} items en {1} bestanden · {2}',
    save: 'ZIP opslaan', share: 'Delen of opslaan in Bestanden',
    saveTip: 'iPhone/iPad: “Deel” → “Bewaar in Bestanden”. Computer: “ZIP opslaan” zet het bestand in je downloadmap.',
    missingFiles: '{0} bestand(en) konden niet worden gelezen – ze staan vermeld in export-errors.txt in de ZIP.',
    cancelled: 'Export geannuleerd.', tooLarge: 'De export is groter dan 4 GB – een gewone ZIP kan dat niet bevatten.',
    noAdmin: 'Alleen beheerders kunnen de export maken.',
    S: {
      families: '{F}', profiles: 'Profielen', family_data: 'Agenda, lijsten, recepten, leden & instellingen', family_areas: 'Agenda, lijsten, recepten, leden & instellingen',
      recipe_images: 'Receptafbeeldingen', public_recipes: 'Gedeelde recepten', tasks: 'Taken',
      household_history: 'Huishoudgeschiedenis', funds: 'Kassen, depots & contracten', expenses: 'Boekingen',
      finance_documents: 'Contractdocumenten', documents: 'Documenten', pinnwand_bilder: 'Prikbordafbeeldingen',
      calendars: 'Eigen agenda’s', calendar_events: 'Afspraken', waste_calendars: 'Afvalkalender',
      ortung: 'Plaatsen & locatie', residence: 'Thuis', smarthome_credentials: 'Smart home',
      dashboard_backgrounds: 'Dashboard', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'README.txt',
    readme: [
      'pinn. – gegevensexport',
      '',
      '{F}: {0}',
      'Gemaakt: {1} door {2} (pinn. {3})',
      '',
      'Inhoud:',
      '  pinn-export.json  beschrijving van de export (indeling, inhoud, bestandslijst)',
      '  data/             alle records per collectie als JSON (zoals opgeslagen in PocketBase)',
      '  files/            documenten, bonnetjes en afbeeldingen: files/<collectie>/<record-ID>/<bestand>',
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
    title: "Dışa aktar: {F}",
    intro: "ZIP dosyası olarak {Fd} tüm verileri – belgeler, fişler ve resimler dahil. Örneğin başka bir NAS'a taşınmak veya kendi yedeğin için.",
    loading: "İçerik kontrol ediliyor …", error: "Olmadı.",
    networkError: "pinn. ile bağlantı yok – lütfen ev ağında veya VPN'de olduğundan emin ol.",
    serverMissing: "export.pb.js ve pinn-export.js (pb_hooks) sunucuda hâlâ eksik.",
    chooseFamily: "Hangi {F}?", contents: "ZIP'in içinde neler var", entries: "{0} kayıt", filesN: "{0} dosya",
    filesTotal: "Toplam dosya", size: "Boyut (yaklaşık)",
    notIncluded: "Dahil değil",
    notIncludedText: "Şifreler, PIN'ler, iCloud, Google ve Home Assistant erişim bilgileri, oturum açmış cihazlar ve anlık bildirim abonelikleri. Başka bir NAS'ta yalnızca yeniden giriş yaparsın. Traccar'daki konum geçmişi de dahil değildir.",
    private: "Özel olduğu için dahil değil: üyesi olmadığın {0} kasa ve diğer profillere ait {1} “Yalnızca ben” takvimi. Taşınma gibi durumlar için tam dışa aktarımı ana yönetici oluşturur.",
    complete: "Tam dışa aktarım – özel kasalar ve tüm profillerin “Yalnızca ben” takvimleri dahildir.",
    security: "ZIP; finans bilgilerini, belgeleri ve acil durum kartlarını şifrelenmemiş olarak içerir. Lütfen güvenli sakla ve e-postayla gönderme.",
    large: "Bu yaklaşık {0} eder. Telefonda bu biraz sürebilir – dışa aktarımı tercihen bilgisayarda yap ve pinn. bu sırada açık kalsın.",
    start: "ZIP oluştur", cancel: "İptal", close: "Kapat", again: "Tekrar dene",
    stepData: "Veriler: {0}", stepFile: "Dosya {0} / {1}", packing: "ZIP hazırlanıyor …",
    keepOpen: "Lütfen dışa aktarım bitene kadar pinn. açık kalsın.",
    done: "Dışa aktarım tamamlandı ✓", doneText: "{0} kayıt ve {1} dosya · {2}",
    save: "ZIP'i kaydet", share: "Paylaş veya Dosyalar'a kaydet",
    saveTip: "iPhone/iPad: “Paylaş” → “Dosyalar'a Kaydet”. Bilgisayar: “ZIP'i kaydet” dosyayı indirilenler klasörüne koyar.",
    missingFiles: "{0} dosya okunamadı – bunlar ZIP içindeki export-errors.txt dosyasında listelenir.",
    cancelled: "Dışa aktarım iptal edildi.", tooLarge: "Dışa aktarım 4 GB'tan büyük – düz bir ZIP bunu taşıyamaz.",
    noAdmin: "Dışa aktarımı yalnızca yöneticiler oluşturabilir.",
    S: {
      families: "{F}", profiles: "Profiller", family_data: "Takvim, listeler, tarifler, üyeler ve ayarlar", family_areas: "Takvim, listeler, tarifler, üyeler ve ayarlar",
      recipe_images: "Tarif resimleri", public_recipes: "Paylaşılan tarifler", tasks: "Görevler",
      household_history: "Ev işi geçmişi", funds: "Kasalar, portföyler ve sözleşmeler", expenses: "İşlemler",
      finance_documents: "Sözleşme belgeleri", documents: "Belgeler", pinnwand_bilder: "Pano resimleri",
      calendars: "Kendi takvimleri", calendar_events: "Etkinlikler", waste_calendars: "Atık takvimi",
      ortung: "Yerler ve konum", residence: "Ev", smarthome_credentials: "Akıllı ev",
      dashboard_backgrounds: "Gösterge paneli", apple_credentials: "iCloud", google_credentials: "Google",
    },
    readmeName: "README.txt",
    readme: [
      "pinn. – veri dışa aktarımı",
      "",
      "{F}: {0}",
      "Oluşturulma: {1}, oluşturan: {2} (pinn. {3})",
      "",
      "İçerik:",
      "  pinn-export.json  dışa aktarımın açıklaması (biçim, içerik, dosya listesi)",
      "  data/             her koleksiyon için tüm kayıtlar JSON olarak (PocketBase'de saklandığı gibi)",
      "  files/            belgeler, fişler ve resimler: files/<koleksiyon>/<kayıt kimliği>/<dosya>",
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
    title: "Eksport: {F}",
    intro: "Wszystkie dane {Fd} jako plik ZIP – razem z dokumentami, paragonami i obrazami. Na przykład do przeniesienia na inny NAS albo jako własna kopia zapasowa.",
    loading: "Sprawdzanie zawartości …", error: "Nie udało się.",
    networkError: "Brak połączenia z pinn. – upewnij się, że jesteś w sieci domowej lub przez VPN.",
    serverMissing: "Na serwerze nadal brakuje plików export.pb.js i pinn-export.js (pb_hooks).",
    chooseFamily: "Wybierz z listy ({F})", contents: "Co trafi do pliku ZIP", entries: "Wpisy: {0}", filesN: "Pliki: {0}",
    filesTotal: "Pliki łącznie", size: "Rozmiar (ok.)",
    notIncluded: "Nie uwzględniono",
    notIncludedText: "Hasła, kody PIN, dane dostępowe do iCloud, Google i Home Assistant, zalogowane urządzenia i subskrypcje powiadomień push. Na innym NAS-ie po prostu zalogujesz się ponownie. Historia lokalizacji z Traccar również nie jest uwzględniona.",
    private: "Nie uwzględniono, bo prywatne: kasy, do których nie należysz (liczba: {0}), oraz kalendarze „Tylko dla mnie” innych profili (liczba: {1}). Pełny eksport – np. na potrzeby przeprowadzki – tworzy główny administrator.",
    complete: "Pełny eksport – wraz z prywatnymi kasami i kalendarzami „Tylko dla mnie” wszystkich profili.",
    security: "Plik ZIP zawiera finanse, dokumenty i karty awaryjne bez szyfrowania. Przechowuj go bezpiecznie i nie wysyłaj e-mailem.",
    large: "To ok. {0}. Na telefonie może to chwilę potrwać – lepiej wyeksportować na komputerze i zostawić pinn. otwarty.",
    start: "Utwórz ZIP", cancel: "Anuluj", close: "Zamknij", again: "Spróbuj ponownie",
    stepData: "Dane: {0}", stepFile: "Plik {0} z {1}", packing: "Przygotowywanie pliku ZIP …",
    keepOpen: "Zostaw pinn. otwarty, dopóki eksport się nie zakończy.",
    done: "Eksport zakończony ✓", doneText: "Wpisy: {0} · pliki: {1} · {2}",
    save: "Zapisz ZIP", share: "Udostępnij lub zapisz w Plikach",
    saveTip: "iPhone/iPad: „Udostępnij” → „Zachowaj w Plikach”. Komputer: „Zapisz ZIP” umieszcza plik w folderze pobranych.",
    missingFiles: "Nie udało się odczytać plików (liczba: {0}) – są wymienione w pliku export-errors.txt wewnątrz ZIP-a.",
    cancelled: "Eksport anulowany.", tooLarge: "Eksport jest większy niż 4 GB – zwykły plik ZIP tego nie pomieści.",
    noAdmin: "Eksport mogą tworzyć tylko administratorzy.",
    S: {
      families: "{F}", profiles: "Profile", family_data: "Kalendarz, listy, przepisy, członkowie i ustawienia", family_areas: "Kalendarz, listy, przepisy, członkowie i ustawienia",
      recipe_images: "Obrazy przepisów", public_recipes: "Udostępnione przepisy", tasks: "Zadania",
      household_history: "Historia obowiązków domowych", funds: "Kasy, portfele i umowy", expenses: "Transakcje",
      finance_documents: "Dokumenty umów", documents: "Dokumenty", pinnwand_bilder: "Obrazy z tablicy",
      calendars: "Własne kalendarze", calendar_events: "Wydarzenia", waste_calendars: "Kalendarz odpadów",
      ortung: "Miejsca i lokalizacja", residence: "Dom", smarthome_credentials: "Inteligentny dom",
      dashboard_backgrounds: "Panel", apple_credentials: "iCloud", google_credentials: "Google",
    },
    readmeName: "README.txt",
    readme: [
      "pinn. – eksport danych",
      "",
      "{F}: {0}",
      "Utworzono: {1}, przez: {2} (pinn. {3})",
      "",
      "Zawartość:",
      "  pinn-export.json  opis eksportu (format, zawartość, lista plików)",
      "  data/             wszystkie rekordy każdej kolekcji jako JSON (tak jak w PocketBase)",
      "  files/            dokumenty, paragony i obrazy: files/<kolekcja>/<identyfikator rekordu>/<plik>",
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
    title: 'Export: {F}',
    intro: 'Všechna data {Fd} jako soubor ZIP – včetně dokumentů, účtenek a obrázků. Například pro přechod na jiný NAS nebo jako vlastní záloha.',
    loading: 'Kontroluje se obsah …', error: 'To se nepovedlo.',
    networkError: 'Žádné spojení s pinn. – zkontroluj prosím, že jsi v domácí síti nebo přes VPN.',
    serverMissing: 'Na serveru stále chybí export.pb.js a pinn-export.js (pb_hooks).',
    chooseFamily: 'Která {F}?', contents: 'Co přijde do ZIPu', entries: '{0} záznamů', filesN: '{0} souborů',
    filesTotal: 'Souborů celkem', size: 'Velikost (přibližně)',
    notIncluded: 'Není zahrnuto',
    notIncludedText: 'Hesla, PIN, přístupové údaje k iCloudu, Googlu a Home Assistant, přihlášená zařízení a odběry push oznámení. Na jiném NAS se prostě přihlásíš znovu. Historie poloh z Traccaru také není zahrnuta.',
    private: 'Není zahrnuto, protože je soukromé: {0} pokladen, jejichž nejsi členem, a {1} kalendářů „Jen pro mě“ jiných profilů. Úplný export – např. pro přechod jinam – vytvoří hlavní správce.',
    complete: 'Úplný export – soukromé pokladny a kalendáře „Jen pro mě“ všech profilů jsou zahrnuty.',
    security: 'ZIP obsahuje finance, dokumenty a nouzové karty nešifrované. Uchovej ho prosím bezpečně a neposílej e-mailem.',
    large: 'To je asi {0}. Na telefonu to může chvíli trvat – raději exportuj na počítači a nech pinn. mezitím otevřené.',
    start: 'Vytvořit ZIP', cancel: 'Zrušit', close: 'Zavřít', again: 'Zkusit znovu',
    stepData: 'Data: {0}', stepFile: 'Soubor {0} z {1}', packing: 'Sestavuje se ZIP …',
    keepOpen: 'Nech prosím pinn. otevřené, dokud export neskončí.',
    done: 'Export dokončen ✓', doneText: '{0} záznamů a {1} souborů · {2}',
    save: 'Uložit ZIP', share: 'Sdílet nebo uložit do Souborů',
    saveTip: 'iPhone/iPad: „Sdílet“ → „Uložit do Souborů“. Počítač: „Uložit ZIP“ uloží soubor do složky stažených souborů.',
    missingFiles: '{0} souborů se nepodařilo přečíst – jsou uvedeny v export-errors.txt uvnitř ZIPu.',
    cancelled: 'Export zrušen.', tooLarge: 'Export je větší než 4 GB – prostý ZIP to neunese.',
    noAdmin: 'Export mohou vytvořit jen správci.',
    S: {
      families: '{F}', profiles: 'Profily', family_data: 'Kalendář, seznamy, recepty, členové a nastavení', family_areas: 'Kalendář, seznamy, recepty, členové a nastavení',
      recipe_images: 'Obrázky receptů', public_recipes: 'Sdílené recepty', tasks: 'Úkoly',
      household_history: 'Historie domácnosti', funds: 'Pokladny, portfolia a smlouvy', expenses: 'Transakce',
      finance_documents: 'Dokumenty ke smlouvám', documents: 'Dokumenty', pinnwand_bilder: 'Obrázky z nástěnky',
      calendars: 'Vlastní kalendáře', calendar_events: 'Události', waste_calendars: 'Kalendář odpadu',
      ortung: 'Místa a poloha', residence: 'Domov', smarthome_credentials: 'Chytrá domácnost',
      dashboard_backgrounds: 'Dashboard', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'README.txt',
    readme: [
      'pinn. – export dat',
      '',
      '{F}: {0}',
      'Vytvořeno: {1} uživatelem {2} (pinn. {3})',
      '',
      'Obsah:',
      '  pinn-export.json  popis exportu (formát, obsah, seznam souborů)',
      '  data/             všechny záznamy podle kolekcí jako JSON (tak, jak jsou uloženy v PocketBase)',
      '  files/            dokumenty, účtenky a obrázky: files/<kolekce>/<id záznamu>/<soubor>',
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
    title: 'Exportera {F}',
    intro: 'Alla data för {Fd} som en ZIP-fil – inklusive dokument, kvitton och bilder. Till exempel för att flytta till en annan NAS eller som egen säkerhetskopia.',
    loading: 'Kontrollerar innehållet …', error: 'Det fungerade inte.',
    networkError: 'Ingen anslutning till pinn. – kontrollera att du är på ditt hemnätverk eller VPN.',
    serverMissing: 'export.pb.js och pinn-export.js (pb_hooks) saknas fortfarande på servern.',
    chooseFamily: 'Välj {F}', contents: 'Det som hamnar i ZIP-filen', entries: '{0} poster', filesN: '{0} filer',
    filesTotal: 'Filer totalt', size: 'Storlek (ca)',
    notIncluded: 'Ingår inte',
    notIncludedText: 'Lösenord, PIN-koder, åtkomstdata för iCloud, Google och Home Assistant, inloggade enheter och push-prenumerationer. På en annan NAS loggar du helt enkelt in igen. Positionshistorik från Traccar ingår inte heller.',
    private: 'Ingår inte eftersom privat: {0} kassa/kassor som du inte är medlem i och {1} kalender/kalendrar ”Bara för mig” från andra profiler. En fullständig export – t.ex. för en flytt – skapas av huvudadministratören.',
    complete: 'Fullständig export – privata kassor och kalendrar ”Bara för mig” från alla profiler ingår.',
    security: 'ZIP-filen innehåller ekonomi, dokument och nödkort okrypterade. Förvara den säkert och skicka den inte med e-post.',
    large: 'Det är ungefär {0}. På en telefon kan det ta en stund – exportera hellre på en dator och låt pinn. vara öppet under tiden.',
    start: 'Skapa ZIP', cancel: 'Avbryt', close: 'Stäng', again: 'Försök igen',
    stepData: 'Data: {0}', stepFile: 'Fil {0} av {1}', packing: 'Sätter ihop ZIP-filen …',
    keepOpen: 'Låt pinn. vara öppet tills exporten är klar.',
    done: 'Exporten är klar ✓', doneText: '{0} poster och {1} filer · {2}',
    save: 'Spara ZIP', share: 'Dela eller spara i Filer',
    saveTip: 'iPhone/iPad: ”Dela” → ”Spara i Filer”. Dator: ”Spara ZIP” lägger filen i din nedladdningsmapp.',
    missingFiles: '{0} fil(er) kunde inte läsas – de listas i export-errors.txt i ZIP-filen.',
    cancelled: 'Exporten avbröts.', tooLarge: 'Exporten är större än 4 GB – en vanlig ZIP-fil kan inte rymma det.',
    noAdmin: 'Bara administratörer kan skapa exporten.',
    S: {
      families: '{F}', profiles: 'Profiler', family_data: 'Kalender, listor, recept, medlemmar och inställningar', family_areas: 'Kalender, listor, recept, medlemmar och inställningar',
      recipe_images: 'Receptbilder', public_recipes: 'Delade recept', tasks: 'Uppgifter',
      household_history: 'Hushållshistorik', funds: 'Kassor, depåer och avtal', expenses: 'Transaktioner',
      finance_documents: 'Avtalsdokument', documents: 'Dokument', pinnwand_bilder: 'Anslagstavlans bilder',
      calendars: 'Egna kalendrar', calendar_events: 'Händelser', waste_calendars: 'Sopkalender',
      ortung: 'Platser och position', residence: 'Hem', smarthome_credentials: 'Smarta hem',
      dashboard_backgrounds: 'Panel', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'README.txt',
    readme: [
      'pinn. – dataexport',
      '',
      '{F}: {0}',
      'Skapad: {1} av {2} (pinn. {3})',
      '',
      'Innehåll:',
      '  pinn-export.json  beskrivning av exporten (format, innehåll, fillista)',
      '  data/             alla poster per samling som JSON (som lagrade i PocketBase)',
      '  files/            dokument, kvitton och bilder: files/<samling>/<post-id>/<fil>',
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
    title: 'Eksportér {F}',
    intro: 'Alle data for {Fd} som en ZIP-fil – inklusive dokumenter, kvitteringer og billeder. For eksempel til flytning til en anden NAS eller som egen sikkerhedskopi.',
    loading: 'Kontrollerer indholdet …', error: 'Det virkede ikke.',
    networkError: 'Ingen forbindelse til pinn. – sørg for, at du er på dit hjemmenetværk eller VPN.',
    serverMissing: 'export.pb.js og pinn-export.js (pb_hooks) mangler stadig på serveren.',
    chooseFamily: 'Vælg {F}', contents: 'Det, der kommer i ZIP-filen', entries: '{0} poster', filesN: '{0} filer',
    filesTotal: 'Filer i alt', size: 'Størrelse (ca.)',
    notIncluded: 'Er ikke med',
    notIncludedText: 'Adgangskoder, PIN-koder, adgangsdata til iCloud, Google og Home Assistant, loggede enheder og push-abonnementer. På en anden NAS logger du blot ind igen. Positionshistorik fra Traccar er heller ikke med.',
    private: 'Er ikke med, fordi det er privat: {0} kasse(r), du ikke er medlem af, og {1} kalender/kalendere »Kun for mig« fra andre profiler. En fuldstændig eksport – fx til en flytning – laves af hovedadministratoren.',
    complete: 'Fuldstændig eksport – private kasser og kalendere »Kun for mig« fra alle profiler er med.',
    security: 'ZIP-filen indeholder økonomi, dokumenter og nødkort ukrypteret. Opbevar den sikkert, og send den ikke med e-mail.',
    large: 'Det er cirka {0}. På en telefon kan det tage et stykke tid – eksportér hellere på en computer, og lad pinn. være åben imens.',
    start: 'Opret ZIP', cancel: 'Annullér', close: 'Luk', again: 'Prøv igen',
    stepData: 'Data: {0}', stepFile: 'Fil {0} af {1}', packing: 'Samler ZIP-filen …',
    keepOpen: 'Lad pinn. være åben, indtil eksporten er færdig.',
    done: 'Eksporten er færdig ✓', doneText: '{0} poster og {1} filer · {2}',
    save: 'Gem ZIP', share: 'Del eller gem i Filer',
    saveTip: 'iPhone/iPad: »Del« → »Gem i Filer«. Computer: »Gem ZIP« lægger filen i din downloadmappe.',
    missingFiles: '{0} fil(er) kunne ikke læses – de står på listen i export-errors.txt i ZIP-filen.',
    cancelled: 'Eksporten blev afbrudt.', tooLarge: 'Eksporten er større end 4 GB – en almindelig ZIP-fil kan ikke rumme det.',
    noAdmin: 'Kun administratorer kan oprette eksporten.',
    S: {
      families: '{F}', profiles: 'Profiler', family_data: 'Kalender, lister, opskrifter, medlemmer og indstillinger', family_areas: 'Kalender, lister, opskrifter, medlemmer og indstillinger',
      recipe_images: 'Opskriftsbilleder', public_recipes: 'Delte opskrifter', tasks: 'Opgaver',
      household_history: 'Husholdningshistorik', funds: 'Kasser, depoter og kontrakter', expenses: 'Transaktioner',
      finance_documents: 'Kontraktdokumenter', documents: 'Dokumenter', pinnwand_bilder: 'Opslagstavlens billeder',
      calendars: 'Egne kalendere', calendar_events: 'Begivenheder', waste_calendars: 'Skraldekalender',
      ortung: 'Steder og position', residence: 'Hjem', smarthome_credentials: 'Smart home',
      dashboard_backgrounds: 'Panel', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'README.txt',
    readme: [
      'pinn. – dataeksport',
      '',
      '{F}: {0}',
      'Oprettet: {1} af {2} (pinn. {3})',
      '',
      'Indhold:',
      '  pinn-export.json  beskrivelse af eksporten (format, indhold, filliste)',
      '  data/             alle poster pr. samling som JSON (som gemt i PocketBase)',
      '  files/            dokumenter, kvitteringer og billeder: files/<samling>/<post-id>/<fil>',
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
    title: 'Eksporter {F}',
    intro: 'Alle data for {Fd} som en ZIP-fil – inkludert dokumenter, kvitteringer og bilder. For eksempel for flytting til en annen NAS eller som egen sikkerhetskopi.',
    loading: 'Kontrollerer innholdet …', error: 'Det fungerte ikke.',
    networkError: 'Ingen forbindelse til pinn. – sørg for at du er på hjemmenettverket eller VPN.',
    serverMissing: 'export.pb.js og pinn-export.js (pb_hooks) mangler fortsatt på serveren.',
    chooseFamily: 'Velg {F}', contents: 'Dette kommer i ZIP-filen', entries: '{0} poster', filesN: '{0} filer',
    filesTotal: 'Filer totalt', size: 'Størrelse (ca.)',
    notIncluded: 'Er ikke med',
    notIncludedText: 'Passord, PIN-koder, tilgangsdata til iCloud, Google og Home Assistant, innloggede enheter og push-abonnementer. På en annen NAS logger du bare inn på nytt. Posisjonshistorikk fra Traccar er heller ikke med.',
    private: 'Er ikke med fordi det er privat: {0} kasse(r) du ikke er medlem av, og {1} kalender/kalendere «Bare for meg» fra andre profiler. En fullstendig eksport – for eksempel ved flytting – lages av hovedadministratoren.',
    complete: 'Fullstendig eksport – private kasser og kalendere «Bare for meg» fra alle profiler er med.',
    security: 'ZIP-filen inneholder økonomi, dokumenter og nødkort ukryptert. Oppbevar den trygt, og ikke send den med e-post.',
    large: 'Det er omtrent {0}. På en telefon kan det ta en stund – eksporter heller på en datamaskin, og la pinn. stå åpen imens.',
    start: 'Lag ZIP', cancel: 'Avbryt', close: 'Lukk', again: 'Prøv igjen',
    stepData: 'Data: {0}', stepFile: 'Fil {0} av {1}', packing: 'Pakker ZIP-filen …',
    keepOpen: 'La pinn. stå åpen til eksporten er ferdig.',
    done: 'Eksporten er ferdig ✓', doneText: '{0} poster og {1} filer · {2}',
    save: 'Lagre ZIP', share: 'Del eller lagre i Filer',
    saveTip: 'iPhone/iPad: «Del» → «Arkiver i Filer». Datamaskin: «Lagre ZIP» legger filen i nedlastingsmappen din.',
    missingFiles: '{0} fil(er) kunne ikke leses – de står i listen i export-errors.txt i ZIP-filen.',
    cancelled: 'Eksporten ble avbrutt.', tooLarge: 'Eksporten er større enn 4 GB – en vanlig ZIP-fil rommer ikke det.',
    noAdmin: 'Bare administratorer kan opprette eksporten.',
    S: {
      families: '{F}', profiles: 'Profiler', family_data: 'Kalender, lister, oppskrifter, medlemmer og innstillinger', family_areas: 'Kalender, lister, oppskrifter, medlemmer og innstillinger',
      recipe_images: 'Oppskriftsbilder', public_recipes: 'Delte oppskrifter', tasks: 'Oppgaver',
      household_history: 'Husholdningshistorikk', funds: 'Kasser, depoter og kontrakter', expenses: 'Transaksjoner',
      finance_documents: 'Kontraktdokumenter', documents: 'Dokumenter', pinnwand_bilder: 'Oppslagstavlens bilder',
      calendars: 'Egne kalendere', calendar_events: 'Avtaler', waste_calendars: 'Avfallskalender',
      ortung: 'Steder og posisjon', residence: 'Hjem', smarthome_credentials: 'Smarthus',
      dashboard_backgrounds: 'Panel', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'README.txt',
    readme: [
      'pinn. – dataeksport',
      '',
      '{F}: {0}',
      'Opprettet: {1} av {2} (pinn. {3})',
      '',
      'Innhold:',
      '  pinn-export.json  beskrivelse av eksporten (format, innhold, filliste)',
      '  data/             alle poster per samling som JSON (slik de er lagret i PocketBase)',
      '  files/            dokumenter, kvitteringer og bilder: files/<samling>/<post-id>/<fil>',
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
    title: 'Vie {F}',
    intro: 'Kaikki {Fd} tiedot ZIP-tiedostona – myös asiakirjat, kuitit ja kuvat. Esimerkiksi siirtoa varten toiselle NAS-laitteelle tai omana varmuuskopiona.',
    loading: 'Tarkistetaan sisältöä …', error: 'Se ei onnistunut.',
    networkError: 'Ei yhteyttä pinn.:iin – varmista, että olet kotiverkossa tai VPN:ssä.',
    serverMissing: 'export.pb.js ja pinn-export.js (pb_hooks) puuttuvat vielä palvelimelta.',
    chooseFamily: 'Valitse {F}', contents: 'Tämä tulee ZIP-tiedostoon', entries: '{0} merkintää', filesN: '{0} tiedostoa',
    filesTotal: 'Tiedostoja yhteensä', size: 'Koko (n.)',
    notIncluded: 'Ei mukana',
    notIncludedText: 'Salasanat, PIN-koodit, iCloudin, Googlen ja Home Assistantin käyttötiedot, kirjautuneet laitteet ja push-tilaukset. Toisella NAS-laitteella kirjaudut vain uudelleen sisään. Traccarin sijaintihistoria ei myöskään ole mukana.',
    private: 'Ei mukana, koska yksityinen: {0} kassa(a), joiden jäsen et ole, ja {1} kalenteri(a) ”Vain minulle” muilta profiileilta. Täydellisen viennin – esimerkiksi muuton yhteydessä – tekee pääylläpitäjä.',
    complete: 'Täydellinen vienti – kaikkien profiilien yksityiset kassat ja ”Vain minulle” -kalenterit ovat mukana.',
    security: 'ZIP-tiedosto sisältää talouden, asiakirjat ja hätäkortit salaamattomina. Säilytä se turvallisesti äläkä lähetä sitä sähköpostilla.',
    large: 'Se on noin {0}. Puhelimella se voi kestää jonkin aikaa – vie mieluummin tietokoneella ja pidä pinn. auki sillä aikaa.',
    start: 'Luo ZIP', cancel: 'Peruuta', close: 'Sulje', again: 'Yritä uudelleen',
    stepData: 'Tiedot: {0}', stepFile: 'Tiedosto {0} / {1}', packing: 'Pakataan ZIP-tiedostoa …',
    keepOpen: 'Pidä pinn. auki, kunnes vienti on valmis.',
    done: 'Vienti on valmis ✓', doneText: '{0} merkintää ja {1} tiedostoa · {2}',
    save: 'Tallenna ZIP', share: 'Jaa tai tallenna Tiedostoihin',
    saveTip: 'iPhone/iPad: ”Jaa” → ”Tallenna Tiedostoihin”. Tietokone: ”Tallenna ZIP” tallentaa tiedoston lataukset-kansioosi.',
    missingFiles: '{0} tiedostoa ei voitu lukea – ne ovat ZIP-tiedoston luettelossa export-errors.txt.',
    cancelled: 'Vienti keskeytettiin.', tooLarge: 'Vienti on yli 4 Gt – tavallinen ZIP-tiedosto ei mahdu sitä.',
    noAdmin: 'Vain ylläpitäjät voivat luoda viennin.',
    S: {
      families: '{F}', profiles: 'Profiilit', family_data: 'Kalenteri, listat, reseptit, jäsenet ja asetukset', family_areas: 'Kalenteri, listat, reseptit, jäsenet ja asetukset',
      recipe_images: 'Reseptikuvat', public_recipes: 'Jaetut reseptit', tasks: 'Tehtävät',
      household_history: 'Kotitalouden historia', funds: 'Kassat, salkut ja sopimukset', expenses: 'Tapahtumat',
      finance_documents: 'Sopimusasiakirjat', documents: 'Asiakirjat', pinnwand_bilder: 'Ilmoitustaulun kuvat',
      calendars: 'Omat kalenterit', calendar_events: 'Tapaamiset', waste_calendars: 'Jätekalenteri',
      ortung: 'Paikat ja sijainti', residence: 'Koti', smarthome_credentials: 'Älykoti',
      dashboard_backgrounds: 'Paneeli', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'README.txt',
    readme: [
      'pinn. – tietojen vienti',
      '',
      '{F}: {0}',
      'Luotu: {1} / {2} (pinn. {3})',
      '',
      'Sisältö:',
      '  pinn-export.json  viennin kuvaus (muoto, sisältö, tiedostoluettelo)',
      '  data/             kaikki merkinnät kokoelmittain JSON-muodossa (sellaisina kuin ne on tallennettu PocketBaseen)',
      '  files/            asiakirjat, kuitit ja kuvat: files/<kokoelma>/<merkinnän-id>/<tiedosto>',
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
    title: '{F} exportálása',
    intro: 'A(z) {Fd} összes adata ZIP-fájlként – a dokumentumokat, blokkokat és képeket is beleértve. Például másik NAS-ra költözéshez vagy saját biztonsági mentésként.',
    loading: 'Tartalom ellenőrzése …', error: 'Ez nem sikerült.',
    networkError: 'A pinn. nem érhető el – győződj meg róla, hogy az otthoni hálózatban vagy VPN-en vagy.',
    serverMissing: 'Az export.pb.js és a pinn-export.js (pb_hooks) még hiányzik a szerverről.',
    chooseFamily: '{F} kiválasztása', contents: 'Ez kerül a ZIP-fájlba', entries: '{0} bejegyzés', filesN: '{0} fájl',
    filesTotal: 'Fájlok összesen', size: 'Méret (kb.)',
    notIncluded: 'Nem része',
    notIncludedText: 'A jelszavak, PIN-kódok, az iCloud, a Google és a Home Assistant hozzáférési adatai, a bejelentkezett eszközök és a push-feliratkozások. A másik NAS-on egyszerűen újra bejelentkezel. A Traccar helyzetelőzményei sem részei.',
    private: 'Nem része, mert privát: {0} olyan alap, amelynek nem vagy tagja, és {1} „Csak nekem” naptár más profiloktól. A teljes exportot – például költözéskor – a főadminisztrátor készítheti el.',
    complete: 'Teljes export – minden profil privát alapjai és „Csak nekem” naptárai benne vannak.',
    security: 'A ZIP-fájl a pénzügyeket, a dokumentumokat és a segélykártyákat titkosítatlanul tartalmazza. Tárold biztonságos helyen, és ne küldd el e-mailben.',
    large: 'Ez kb. {0}. Telefonon eltarthat egy ideig – inkább számítógépen exportálj, és közben tartsd nyitva a pinn.-t.',
    start: 'ZIP létrehozása', cancel: 'Mégse', close: 'Bezárás', again: 'Újra',
    stepData: 'Adatok: {0}', stepFile: '{0}. fájl / {1}', packing: 'ZIP-fájl csomagolása …',
    keepOpen: 'Tartsd nyitva a pinn.-t, amíg az export el nem készül.',
    done: 'Az export elkészült ✓', doneText: '{0} bejegyzés és {1} fájl · {2}',
    save: 'ZIP mentése', share: 'Megosztás vagy mentés a Fájlokba',
    saveTip: 'iPhone/iPad: „Megosztás” → „Mentés a Fájlokba”. Számítógép: a „ZIP mentése” a fájlt a Letöltések mappába menti.',
    missingFiles: '{0} fájlt nem sikerült beolvasni – ezeket az export-errors.txt listázza a ZIP-fájlban.',
    cancelled: 'Az export megszakítva.', tooLarge: 'Az export 4 GB-nál nagyobb – egy hagyományos ZIP-fájlba nem fér bele.',
    noAdmin: 'Exportot csak adminisztrátorok készíthetnek.',
    S: {
      families: '{F}', profiles: 'Profilok', family_data: 'Naptár, listák, receptek, tagok és beállítások', family_areas: 'Naptár, listák, receptek, tagok és beállítások',
      recipe_images: 'Receptképek', public_recipes: 'Megosztott receptek', tasks: 'Feladatok',
      household_history: 'Háztartási előzmények', funds: 'Alapok, portfóliók és szerződések', expenses: 'Tranzakciók',
      finance_documents: 'Szerződéses dokumentumok', documents: 'Dokumentumok', pinnwand_bilder: 'Faliújság-képek',
      calendars: 'Saját naptárak', calendar_events: 'Időpontok', waste_calendars: 'Hulladéknaptár',
      ortung: 'Helyek és helyzet', residence: 'Otthon', smarthome_credentials: 'Okosotthon',
      dashboard_backgrounds: 'Műszerfal', apple_credentials: 'iCloud', google_credentials: 'Google',
    },
    readmeName: 'README.txt',
    readme: [
      'pinn. – adatexport',
      '',
      '{F}: {0}',
      'Létrehozva: {1} / {2} (pinn. {3})',
      '',
      'Tartalom:',
      '  pinn-export.json  az export leírása (formátum, tartalom, fájllista)',
      '  data/             minden bejegyzés gyűjteményenként JSON-formátumban (úgy, ahogy a PocketBase-ben tárolva vannak)',
      '  files/            dokumentumok, blokkok és képek: files/<gyűjtemény>/<bejegyzés-azonosító>/<fájl>',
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
    title: "Експорт: {F}",
    intro: "Усі дані {Fd} як файл ZIP – разом із документами, чеками та зображеннями. Наприклад, щоб перенести на інший NAS або як власну резервну копію.",
    loading: "Перевірка вмісту …", error: "Не вийшло.",
    networkError: "Немає зв’язку з pinn. – переконайся, що ти в домашній мережі або через VPN.",
    serverMissing: "На сервері ще немає export.pb.js і pinn-export.js (pb_hooks).",
    chooseFamily: "Обери зі списку ({F})", contents: "Що потрапить до ZIP", entries: "Записи: {0}", filesN: "Файли: {0}",
    filesTotal: "Файлів загалом", size: "Розмір (прибл.)",
    notIncluded: "Не включено",
    notIncludedText: "Паролі, PIN-коди, дані доступу до iCloud, Google і Home Assistant, виконані входи на пристроях і підписки на push-сповіщення. На іншому NAS ти просто увійдеш знову. Історія місцезнаходження з Traccar також не включена.",
    private: "Не включено, бо приватне: каси, учасником яких ти не є (кількість: {0}), та календарі «Лише для мене» інших профілів (кількість: {1}). Повний експорт – наприклад, для переїзду – створює головний адміністратор.",
    complete: "Повний експорт – разом із приватними касами та календарями «Лише для мене» всіх профілів.",
    security: "ZIP містить фінанси, документи та екстрені картки без шифрування. Зберігай його надійно й не надсилай е-поштою.",
    large: "Це приблизно {0}. На телефоні це може тривати доволі довго – краще експортувати на комп’ютері й тримати pinn. відкритим.",
    start: "Створити ZIP", cancel: "Скасувати", close: "Закрити", again: "Спробувати ще раз",
    stepData: "Дані: {0}", stepFile: "Файл {0} з {1}", packing: "Збирання ZIP …",
    keepOpen: "Тримай pinn. відкритим, доки експорт не завершиться.",
    done: "Експорт завершено ✓", doneText: "Записи: {0} · файли: {1} · {2}",
    save: "Зберегти ZIP", share: "Поділитися або зберегти у «Файли»",
    saveTip: "iPhone/iPad: «Поділитися» → «Зберегти у «Файли»». Комп’ютер: «Зберегти ZIP» кладе файл у теку завантажень.",
    missingFiles: "Не вдалося прочитати файли (кількість: {0}) – вони перелічені у файлі export-errors.txt усередині ZIP.",
    cancelled: "Експорт скасовано.", tooLarge: "Експорт більший за 4 ГБ – звичайний ZIP стільки не вмістить.",
    noAdmin: "Створювати експорт можуть лише адміністратори.",
    S: {
      families: "{F}", profiles: "Профілі", family_data: "Календар, списки, рецепти, учасники й налаштування", family_areas: "Календар, списки, рецепти, учасники й налаштування",
      recipe_images: "Зображення рецептів", public_recipes: "Спільні рецепти", tasks: "Завдання",
      household_history: "Історія домашніх справ", funds: "Каси, портфелі та договори", expenses: "Операції",
      finance_documents: "Документи договорів", documents: "Документи", pinnwand_bilder: "Зображення з дошки",
      calendars: "Власні календарі", calendar_events: "Події", waste_calendars: "Календар вивезення сміття",
      ortung: "Місця й місцезнаходження", residence: "Дім", smarthome_credentials: "Розумний дім",
      dashboard_backgrounds: "Панель", apple_credentials: "iCloud", google_credentials: "Google",
    },
    readmeName: "README.txt",
    readme: [
      "pinn. – експорт даних",
      "",
      "{F}: {0}",
      "Створено: {1}, ким: {2} (pinn. {3})",
      "",
      "Вміст:",
      "  pinn-export.json  опис експорту (формат, вміст, список файлів)",
      "  data/             усі записи кожної колекції як JSON (так, як у PocketBase)",
      "  files/            документи, чеки та зображення: files/<колекція>/<ідентифікатор запису>/<файл>",
      "",
      "Не включено: паролі, PIN-коди, дані доступу (iCloud, Google, Home Assistant),",
      "виконані входи на пристроях, підписки на push-сповіщення та історію місцезнаходження з Traccar.",
      "",
      "Увага: цей файл містить фінанси, документи та екстрені картки без шифрування.",
      "Зберігай його надійно.",
    ],
  };

  var S = { opts: {}, lang: 'en', wg: false, info: null, family: '', running: false, cancel: false, result: null, message: null, url: '' };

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
  function number(n) { try { return Number(n || 0).toLocaleString(locale()); } catch (e) { return String(n || 0); } }
  function size(b) {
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
    }, function () { var e = new Error(t('networkError')); e.code = 'network'; throw e; });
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
    }, function () { var e = new Error(t('networkError')); e.code = 'network'; throw e; });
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
  function dosTime(d) {
    return {
      time: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31),
      date: (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31),
    };
  }
  function Zip() { this.parts = []; this.central = []; this.offset = 0; this.count = 0; this.dz = dosTime(new Date()); }
  // name: path in the ZIP; u8: content; pack: try to compress
  Zip.prototype.add = function (name, u8, pack) {
    var self = this;
    var crc = crc32(u8);
    var p = pack && u8.length > 512 ? deflate(u8) : Promise.resolve(null);
    return p.then(function (z) {
      var method = 0, data = u8;
      if (z && z.length < u8.length) { method = 8; data = z; }
      if (self.offset + data.length + 1024 > 0xFFFFFFFF) { var e = new Error(t('tooLarge')); e.code = 'too_large'; throw e; }
      var nb = ENC.encode(name);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(8, method, true); h.setUint16(10, self.dz.time, true); h.setUint16(12, self.dz.date, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, u8.length, true);
      h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, method, true); c.setUint16(12, self.dz.time, true); c.setUint16(14, self.dz.date, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, u8.length, true);
      c.setUint16(28, nb.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true);
      c.setUint16(36, 0, true); c.setUint32(38, 0, true); c.setUint32(42, self.offset, true);
      self.parts.push(new Uint8Array(h.buffer), nb, new Blob([data]));
      self.central.push(new Uint8Array(c.buffer), nb);
      self.offset += 30 + nb.length + data.length;
      self.count++;
    });
  };
  Zip.prototype.addText = function (name, text, pack) { return this.add(name, ENC.encode(text), pack !== false); };
  Zip.prototype.blob = function () {
    var cdSize = 0;
    this.central.forEach(function (x) { cdSize += x.length; });
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(4, 0, true); e.setUint16(6, 0, true);
    e.setUint16(8, this.count & 0xFFFF, true); e.setUint16(10, this.count & 0xFFFF, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, this.offset, true); e.setUint16(20, 0, true);
    return new Blob(this.parts.concat(this.central, [new Uint8Array(e.buffer)]), { type: 'application/zip' });
  };
  function safe(s) {
    s = String(s || '').replace(/[\u0000-\u001f\u007f\/\\:*?"<>|]+/g, '_').replace(/^\.+/, '_').trim();
    return s.slice(0, 180) || 'file';
  }
  function slug(s) {
    var x = String(s || '').normalize ? String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '') : String(s || '');
    x = x.replace(/ß/g, 'ss').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
    return x.slice(0, 40) || 'family';
  }
  function today() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* ---------- Export ---------- */
  function runExport() {
    if (S.running) return;
    S.running = true; S.cancel = false; S.result = null; S.message = null; releaseUrl();
    render();
    var info = S.info, fam = info.family.id;
    var zip = new Zip();
    // Description pinn-export.json (English keys since 2.0.0, format version 3 – the former German keys are listed in
    // MIGRATION-2.0.md)
    var manifest = {
      format: info.format || 'pinn-family-export', formatVersion: info.formatVersion || 3,
      appVersion: info.version || '', exportedAt: new Date().toISOString(), exportedBy: info.exportedBy || '',
      language: S.lang, family: info.family, complete: !!info.complete,
      omitted: info.omitted || {}, notIncluded: info.notIncluded || [],
      collections: {}, files: [], missing: [],
    };
    var entries = 0, fileList = [];
    var listS = (info.collections || []).slice();
    var stop = function () { if (S.cancel) { var e = new Error(t('cancelled')); e.code = 'aborted'; throw e; } };

    // 1) Collections
    var chain = Promise.resolve();
    listS.forEach(function (s) {
      chain = chain.then(function () {
        stop();
        progress(t('stepData', label(s.name)), 0);
        return api('/api/pinn/export/collection?' + q({ family: fam, name: s.name })).then(function (r) {
          stop();
          var recs = r.records || [];
          entries += recs.length;
          manifest.collections[s.name] = { file: 'data/' + s.name + '.json', count: recs.length, label: label(s.name) };
          (r.files || []).forEach(function (d) { d.collection = s.name; fileList.push(d); });
          return zip.addText('data/' + s.name + '.json', JSON.stringify(recs, null, 1), true);
        });
      });
    });

    // 2) Files – one after another, so that the NAS and battery stay relaxed
    chain = chain.then(function () {
      var i = 0, n = fileList.length;
      function next() {
        stop();
        if (i >= n) return Promise.resolve();
        var d = fileList[i++];
        progress(t('stepFile', number(i), number(n)), n ? i / n : 1);
        var path = 'files/' + safe(d.collection) + '/' + safe(d.record) + '/' + safe(d.name);
        return apiBytes('/api/pinn/export/file?' + q({ family: fam, collection: d.collection, record: d.record, name: d.name }))
          .then(function (buf) {
            stop();
            var u8 = new Uint8Array(buf);
            manifest.files.push({ path: path, collection: d.collection, record: d.record, field: d.field, name: d.name, size: u8.length });
            return zip.add(path, u8, false);
          }, function (err) {
            if (err.code === 'network' || err.code === 'aborted' || err.code === 'too_large') throw err;
            manifest.missing.push({ collection: d.collection, record: d.record, name: d.name, error: err.message });
          })
          .then(next);
      }
      return next();
    });

    // 3) Description, read-me, ZIP
    chain = chain.then(function () {
      stop();
      progress(t('packing'), 1);
      var L = T[S.lang] || T.en;
      var readme = function (lang) {
        var keep = S.lang; S.lang = lang;
        var txt = t('readme', info.family.name, new Date().toLocaleString(locale()), info.exportedBy || '-', info.version || '-');
        S.lang = keep; return txt.split('\n').map(cap).join('\n') + '\n';
      };
      var work = [
        zip.addText('pinn-export.json', JSON.stringify(manifest, null, 2), true),
        zip.addText((L.readmeName || 'README.txt'), readme(S.lang), false),
      ];
      if (S.lang !== 'en') work.push(zip.addText('README.txt', readme('en'), false));
      if (manifest.missing.length) {
        work.push(zip.addText('export-errors.txt', manifest.missing.map(function (f) {
          return f.collection + '/' + f.record + '/' + f.name + '  –  ' + f.error;
        }).join('\n') + '\n', false));
      }
      return Promise.all(work);
    }).then(function () {
      var blob = zip.blob();
      var name = 'pinn-export_' + slug(info.family.name) + '_' + today() + '.zip';
      S.result = { blob: blob, name: name, entries: entries, files: manifest.files.length, missing: manifest.missing.length };
      try { S.url = URL.createObjectURL(blob); } catch (e) { S.url = ''; }
      S.running = false;
      render();
    }, function (err) {
      S.running = false;
      S.message = err.code === 'aborted' ? { kind: 'info', text: t('cancelled') } : { kind: 'err', text: err.message || t('error') };
      render();
    });
  }

  function releaseUrl() {
    if (S.url) { try { URL.revokeObjectURL(S.url); } catch (e) { /* ignore */ } }
    S.url = '';
  }
  function share() {
    var r = S.result;
    if (!r) return;
    try {
      var file = new File([r.blob], r.name, { type: 'application/zip' });
      navigator.share({ files: [file], title: r.name }).catch(function () { /* cancelled */ });
    } catch (e) { /* not possible */ }
  }
  function canShare() {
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
  function head() {
    return '<div class="px-head"><h2>' + esc(t('title')) + '</h2>' +
      (S.running ? '' : '<button type="button" class="px-x" data-px="close" aria-label="' + esc(t('close')) + '">✕</button>') + '</div>';
  }
  function msg(kind, text) { return '<div class="px-msg ' + kind + '">' + esc(text) + '</div>'; }

  function render() {
    if (!S.root) return;
    var el = S.root.querySelector('#px_sheet');
    var h = head();

    if (S.running) {
      h += '<p class="px-p">' + esc(t('keepOpen')) + '</p>' +
        '<div class="px-bar"><i id="px_bar"></i></div><div class="px-step" id="px_step">' + esc(t('loading')) + '</div>' +
        '<div class="px-nav"><button type="button" class="px-btn2" data-px="cancel">' + esc(t('cancel')) + '</button></div>';
      el.innerHTML = h;
      return;
    }

    if (S.result) {
      var r = S.result;
      h += '<div class="px-big">📦</div><p class="px-p" style="text-align:center;margin-bottom:.3rem"><b>' + esc(t('done')) + '</b></p>' +
        '<p class="px-p" style="text-align:center">' + esc(t('doneText', number(r.entries), number(r.files), size(r.blob.size))) + '</p>';
      if (r.missing) h += msg('warn', t('missingFiles', number(r.missing)));
      if (canShare()) h += '<button type="button" class="px-btn px-full" data-px="share">' + esc(t('share')) + '</button>';
      if (S.url) {
        h += '<a class="' + (canShare() ? 'px-btn2' : 'px-btn') + ' px-full" style="display:flex;justify-content:center;text-decoration:none;box-sizing:border-box" href="' + esc(S.url) +
          '" download="' + esc(r.name) + '">' + esc(t('save')) + '</a>';
      }
      h += '<p class="px-p" style="margin-top:.8rem;font-size:.78rem">' + esc(t('saveTip')) + '</p>' + msg('info', t('security'));
      h += '<div class="px-nav"><button type="button" class="px-btn" data-px="close">' + esc(t('close')) + '</button></div>';
      el.innerHTML = h;
      return;
    }

    if (!S.info) {
      h += S.message ? msg(S.message.kind, S.message.text) +
        '<div class="px-nav"><button type="button" class="px-btn2" data-px="close">' + esc(t('close')) + '</button>' +
        '<button type="button" class="px-btn" data-px="load">' + esc(t('again')) + '</button></div>'
        : '<p class="px-p">' + esc(t('loading')) + '</p>';
      el.innerHTML = h;
      return;
    }

    var info = S.info;
    h += '<p class="px-p">' + esc(t('intro')) + '</p>';
    if (info.families && info.families.length > 1) {
      h += '<label class="px-label" for="px_fam">' + esc(cap(t('chooseFamily'))) + '</label><select class="px-select" id="px_fam">';
      info.families.forEach(function (f) {
        h += '<option value="' + esc(f.id) + '"' + (f.id === info.family.id ? ' selected' : '') + '>' + esc(f.name) + '</option>';
      });
      h += '</select>';
    }
    h += '<span class="px-label">' + esc(t('contents')) + (info.families && info.families.length > 1 ? '' : ' · ' + esc(info.family.name)) + '</span><div class="px-sum">';
    var sum = 0;
    (info.collections || []).forEach(function (s) {
      sum += s.count;
      h += '<div class="px-row"><span class="px-rl">' + esc(label(s.name)) + '</span><span class="px-rv">' +
        esc(t('entries', number(s.count))) + (s.files ? ' · ' + esc(t('filesN', number(s.files))) : '') + '</span></div>';
    });
    h += '<div class="px-row px-tot"><span class="px-rl">' + esc(t('filesTotal')) + '</span><span class="px-rv">' + esc(number(info.files)) + '</span></div>';
    if (info.bytes) h += '<div class="px-row px-tot"><span class="px-rl">' + esc(t('size')) + '</span><span class="px-rv">' + esc(size(info.bytes)) + '</span></div>';
    h += '</div>';

    var a = info.omitted || {};
    if (info.complete) h += msg('info', t('complete'));
    else if ((a.funds || 0) + (a.calendars || 0) > 0) h += msg('warn', t('private', number(a.funds || 0), number(a.calendars || 0)));
    h += '<span class="px-label">' + esc(t('notIncluded')) + '</span><p class="px-p" style="font-size:.8rem;margin:0">' + esc(t('notIncludedText')) + '</p>';
    if ((info.bytes || 0) > 300 * 1024 * 1024) h += msg('warn', t('large', size(info.bytes)));
    h += msg('info', t('security'));
    if (S.message) h += msg(S.message.kind, S.message.text);
    h += '<div class="px-nav"><button type="button" class="px-btn2" data-px="close">' + esc(t('cancel')) + '</button>' +
      '<button type="button" class="px-btn" data-px="start"' + (sum ? '' : ' disabled') + '>⬇︎ ' + esc(t('start')) + '</button></div>';
    el.innerHTML = h;
  }

  function progress(text, share) {
    if (!S.root) return;
    var st = S.root.querySelector('#px_step'), bar = S.root.querySelector('#px_bar');
    if (st) st.textContent = text;
    if (bar && share !== undefined && share !== null) bar.style.width = Math.max(3, Math.min(100, Math.round(share * 100))) + '%';
  }

  function load(family) {
    S.info = null; S.message = null; render();
    return api('/api/pinn/export/overview?' + q({ family: family || '' })).then(function (info) {
      S.info = info;
      S.wg = !!(info.family && (info.family.housing === 'shared_flat' || info.family.housing === 'wg'));
      render();
    }, function (e) {
      var text = e.code === 'network' ? t('networkError') : (e.status === 404 && !e.code ? t('serverMissing') : (e.code === 'admin' ? t('noAdmin') : e.message));
      S.message = { kind: 'err', text: text };
      render();
    });
  }

  function onClick(ev) {
    if (ev.target === S.root && !S.running) { close(); return; }
    var b = ev.target.closest ? ev.target.closest('[data-px]') : null;
    if (!b) return;
    var a = b.getAttribute('data-px');
    if (a === 'close') close();
    else if (a === 'cancel') { S.cancel = true; progress(t('cancelled')); }
    else if (a === 'start') runExport();
    else if (a === 'share') share();
    else if (a === 'load') load(S.family);
  }
  function onChange(ev) {
    if (ev.target && ev.target.id === 'px_fam') { S.family = ev.target.value; load(S.family); }
  }

  function close() {
    if (S.running) return;
    if (S.root) S.root.classList.add('hidden');
    releaseUrl();
    S.result = null;
    if (typeof S.opts.onClose === 'function') { try { S.opts.onClose(); } catch (e) { /* ignore */ } }
  }

  function open(opts) {
    S.opts = opts || {};
    var cur = (window.PINN_I18N && window.PINN_I18N.current) || 'en';
    S.lang = LANGS.indexOf(cur) !== -1 ? cur : 'en';
    S.wg = !!S.opts.wg;
    S.family = S.opts.family || S.opts.familie || '';   // option "familie" until 2.0.0
    S.result = null; S.message = null; S.running = false;
    releaseUrl();
    ensureRoot();
    return load(S.family);
  }

  window.PinnExport = { open: open };
})();
