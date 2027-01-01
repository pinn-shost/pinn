#!/bin/sh
# ─────────────────────────────────────────────────────────────
#  pinn. – installation and update in one step ("setup.exe" for the NAS)
#
#  How to use:
#   1. In the UGREEN file manager, create a folder, e.g. /volume1/docker/Pocketbase
#      (for an update: the existing project folder).
#   2. Put the unzipped release folder from GitHub ("pinn-main" or e.g. "pinn-1.39.0") into this
#      folder as it is. Single loose pinn. files (also in a subfolder "neu") still work as well;
#      download suffixes like "file (1).js" don't matter.
#   3. Log in via SSH and run:
#        cd /volume1/docker/Pocketbase && sudo sh pinn-*/pinn-setup.sh
#      (if pinn. is already installed, this works too:  sudo sh pinn-setup.sh)
#   4. The script copies everything into place, creates missing folders, starts pinn. and shows
#      the address where the setup continues in the browser.
#
#  Repository layout = installation layout (since 1.39.0): every file in the release lies at the
#  same relative path at which it ends up in the project folder:
#     pb_hooks/      server hooks and their helper modules  → ./pb_hooks
#     pb_public/     the web app (index.html, icons, js/, css/, i18n/, vendor/)  → ./pb_public
#     caddy/         Caddyfile  → ./caddy/Caddyfile
#     src/           sources of pb_public/index.html (put together by src/build.js before every release)
#                    – not installed, the release already contains the built index.html
#     *.sh, docker-compose.yaml, env.txt, README, LICENSE  → project folder
#  Releases up to 2.7.0 also had an index.html at the top: only a placeholder for the update button of
#  pinn. 1.38 and older. One that is still lying around is recognised and never installed.
#
#  Output language: automatic (German, English, French, Spanish), can be fixed with e.g.
#  sudo sh pinn-setup.sh --lang en
#  Replaced files are kept in _alt/<date>/ just in case. Your data (pb_data, konfig, backups,
#  caddy/data …) is never touched. Files that an earlier version installed and the app no longer
#  uses (list OBSOLETE below, since 1.102.1) are moved to _alt/<date>/ as well – nothing else is removed.
#  Functions that left pinn. as add-ons (since 1.172.0: board, chat, year in review, voice & widgets) are installed
#  from the folder addons/ of the release if the installation had them (block "carved add-ons" below); a copy of
#  their files goes to pb_data/pinn_addons/files/ (the folder pinn. keeps for its add-ons; until 2.0.2 pinn_erweiterungen/dateien).
#  Once pinn. is installed, updates also work with a button in the app (Settings → System →
#  Backups & updates) – the container "wartung" runs exactly this script for that.
# ─────────────────────────────────────────────────────────────

cd "$(dirname "$0")" || exit 1
OWN_FOLDER=""   # release folder this script was started from (empty = project folder)
# Started from the unzipped GitHub folder (pinn-main/pinn-setup.sh, pinn-1.39.0/pinn-setup.sh …)?
# Then the project folder is one level up.
case "$(basename "$(pwd)")" in
  pinn-main|pinn-master|pinn-[0-9]*|pinn-v[0-9]*) OWN_FOLDER=$(basename "$(pwd)"); cd .. || exit 1 ;;
esac
PROJECT=$(pwd)

# ── Language ────────────────────────────────────────────────
L=""
if [ "$1" = "--lang" ] && [ -n "$2" ]; then L=$(echo "$2" | cut -c1-2); fi
[ -z "$L" ] && L=$(echo "${LC_ALL:-${LC_MESSAGES:-${LANG:-en}}}" | cut -c1-2)
case "$L" in de|en|fr|es) ;; *) L=en ;; esac

m() {
  case "$L:$1" in
    de:root) echo "Bitte mit sudo starten:  sudo sh pinn-setup.sh" ;;
    en:root) echo "Please run with sudo:  sudo sh pinn-setup.sh" ;;
    fr:root) echo "Veuillez lancer avec sudo :  sudo sh pinn-setup.sh" ;;
    es:root) echo "Ejecútalo con sudo:  sudo sh pinn-setup.sh" ;;
    de:docker) echo "Docker fehlt. Bitte im UGOS-App-Center „Docker“ installieren und das Skript erneut starten." ;;
    en:docker) echo "Docker is missing. Please install “Docker” from the UGOS App Center and run the script again." ;;
    fr:docker) echo "Docker est absent. Installez « Docker » depuis l'App Center d'UGOS et relancez le script." ;;
    es:docker) echo "Falta Docker. Instala «Docker» desde el App Center de UGOS y vuelve a ejecutar el script." ;;
    de:compose) echo "Docker Compose ist zu alt (mindestens 2.17 nötig). Bitte Docker im UGOS-App-Center aktualisieren." ;;
    en:compose) echo "Docker Compose is too old (2.17 or later required). Please update Docker in the UGOS App Center." ;;
    fr:compose) echo "Docker Compose est trop ancien (2.17 minimum). Mettez Docker à jour dans l'App Center d'UGOS." ;;
    es:compose) echo "Docker Compose es demasiado antiguo (se necesita 2.17 o posterior). Actualiza Docker en el App Center de UGOS." ;;
    de:nocompose) echo "docker-compose.yaml fehlt in $PROJECT – bitte alle pinn.-Dateien in diesen Ordner legen." ;;
    en:nocompose) echo "docker-compose.yaml is missing in $PROJECT – please put all pinn. files into this folder." ;;
    fr:nocompose) echo "docker-compose.yaml manque dans $PROJECT – placez tous les fichiers pinn. dans ce dossier." ;;
    es:nocompose) echo "Falta docker-compose.yaml en $PROJECT – coloca todos los archivos de pinn. en esta carpeta." ;;
    de:sort) echo "Dateien werden einsortiert …" ;;
    en:sort) echo "Sorting files …" ;;
    fr:sort) echo "Rangement des fichiers …" ;;
    es:sort) echo "Ordenando los archivos …" ;;
    de:sorted) echo "Datei(en) einsortiert" ;;
    en:sorted) echo "file(s) sorted" ;;
    fr:sorted) echo "fichier(s) rangé(s)" ;;
    es:sorted) echo "archivo(s) ordenado(s)" ;;
    de:nothing) echo "Keine neuen Dateien zum Einsortieren" ;;
    en:nothing) echo "No new files to sort" ;;
    fr:nothing) echo "Aucun nouveau fichier à ranger" ;;
    es:nothing) echo "No hay archivos nuevos que ordenar" ;;
    de:addon) echo "Add-on übernommen (war bisher Teil von pinn.):" ;;
    en:addon) echo "Add-on taken over (was part of pinn. until now):" ;;
    fr:addon) echo "Module complémentaire repris (faisait partie de pinn. jusqu'ici) :" ;;
    es:addon) echo "Complemento adoptado (hasta ahora formaba parte de pinn.):" ;;
    de:cleaned) echo "alte, nicht mehr benutzte Datei(en) aufgeräumt" ;;
    en:cleaned) echo "old, unused file(s) tidied up" ;;
    fr:cleaned) echo "ancien(s) fichier(s) inutilisé(s) rangé(s)" ;;
    es:cleaned) echo "archivo(s) antiguo(s) sin uso ordenado(s)" ;;
    de:dirs) echo "Ordner angelegt bzw. vorhanden" ;;
    en:dirs) echo "Folders created or present" ;;
    fr:dirs) echo "Dossiers créés ou présents" ;;
    es:dirs) echo "Carpetas creadas o existentes" ;;
    de:env) echo ".env angelegt (muss nicht ausgefüllt werden – alles geht in der Einrichtung in pinn.)" ;;
    en:env) echo ".env created (no need to fill it in – everything is done in the pinn. setup)" ;;
    fr:env) echo ".env créé (inutile de le remplir – tout se fait dans la configuration de pinn.)" ;;
    es:env) echo ".env creado (no hace falta rellenarlo – todo se hace en la configuración de pinn.)" ;;
    de:hooks) echo "Diese Server-Dateien fehlen noch in pb_hooks:" ;;
    en:hooks) echo "These server files are still missing in pb_hooks:" ;;
    fr:hooks) echo "Ces fichiers serveur manquent encore dans pb_hooks :" ;;
    es:hooks) echo "Todavía faltan estos archivos de servidor en pb_hooks:" ;;
    de:start) echo "pinn. wird gestartet (beim ersten Mal lädt das NAS PocketBase und die Container – das kann einige Minuten dauern) …" ;;
    en:start) echo "Starting pinn. (the first time, the NAS downloads PocketBase and the containers – this can take a few minutes) …" ;;
    fr:start) echo "Démarrage de pinn. (la première fois, le NAS télécharge PocketBase et les conteneurs – cela peut prendre quelques minutes) …" ;;
    es:start) echo "Iniciando pinn. (la primera vez el NAS descarga PocketBase y los contenedores – puede tardar unos minutos) …" ;;
    de:startfail) echo "Starten fehlgeschlagen. Hat das NAS Internet (github.com, Docker Hub)? Ausgabe oben prüfen." ;;
    en:startfail) echo "Start failed. Does the NAS have internet access (github.com, Docker Hub)? Check the output above." ;;
    fr:startfail) echo "Échec du démarrage. Le NAS a-t-il accès à Internet (github.com, Docker Hub) ? Vérifiez la sortie ci-dessus." ;;
    es:startfail) echo "Error al iniciar. ¿Tiene Internet el NAS (github.com, Docker Hub)? Revisa la salida de arriba." ;;
    de:wait) echo "Warte auf pinn. …" ;;
    en:wait) echo "Waiting for pinn. …" ;;
    fr:wait) echo "Attente de pinn. …" ;;
    es:wait) echo "Esperando a pinn. …" ;;
    de:noresp) echo "pinn. antwortet noch nicht. Log ansehen:  docker logs pocketbase --tail 80" ;;
    en:noresp) echo "pinn. isn't responding yet. Show the log:  docker logs pocketbase --tail 80" ;;
    fr:noresp) echo "pinn. ne répond pas encore. Voir le journal :  docker logs pocketbase --tail 80" ;;
    es:noresp) echo "pinn. aún no responde. Ver el registro:  docker logs pocketbase --tail 80" ;;
    de:running) echo "pinn. läuft" ;;
    en:running) echo "pinn. is running" ;;
    fr:running) echo "pinn. fonctionne" ;;
    es:running) echo "pinn. está en marcha" ;;
    de:next1) echo "Weiter geht's im Browser (Computer oder Handy im selben WLAN):" ;;
    en:next1) echo "Continue in the browser (computer or phone on the same Wi-Fi):" ;;
    fr:next1) echo "La suite se passe dans le navigateur (ordinateur ou téléphone sur le même Wi-Fi) :" ;;
    es:next1) echo "Continúa en el navegador (ordenador o móvil en la misma Wi-Fi):" ;;
    de:next2) echo "→ „Als Hauptadmin anmelden“ – Passwort beim ersten Mal:  Admin" ;;
    en:next2) echo "→ “Log in as main admin” – password the first time:  Admin" ;;
    fr:next2) echo "→ « Se connecter en administrateur principal » – mot de passe la première fois :  Admin" ;;
    es:next2) echo "→ «Iniciar sesión como administrador principal» – contraseña la primera vez:  Admin" ;;
    de:next3) echo "→ eigenes Passwort festlegen – danach führt dich der Einrichtungs-Assistent durch alles Weitere." ;;
    en:next3) echo "→ set your own password – then the setup assistant guides you through everything else." ;;
    fr:next3) echo "→ définissez votre mot de passe – l'assistant de configuration vous guide ensuite pour tout le reste." ;;
    es:next3) echo "→ elige tu propia contraseña – después el asistente de configuración te guía en todo lo demás." ;;
    de:done) echo "pinn. ist eingerichtet und läuft unter:" ;;
    en:done) echo "pinn. is set up and running at:" ;;
    fr:done) echo "pinn. est configuré et fonctionne à l'adresse :" ;;
    es:done) echo "pinn. está configurado y funciona en:" ;;
    de:local) echo "Im Heimnetz außerdem:" ;;
    en:local) echo "Also on the home network:" ;;
    fr:local) echo "Également sur le réseau domestique :" ;;
    es:local) echo "También en la red de casa:" ;;
    de:libs) echo "Bibliotheken für PDF-Import und Foto-Texterkennung werden geladen …" ;;
    en:libs) echo "Downloading libraries for PDF import and photo text recognition …" ;;
    fr:libs) echo "Téléchargement des bibliothèques pour l'import PDF et la reconnaissance de texte …" ;;
    es:libs) echo "Descargando las bibliotecas para importar PDF y reconocer texto en fotos …" ;;
    de:libsok) echo "Bibliotheken vorhanden (PDF-Import, Foto-Texterkennung)" ;;
    en:libsok) echo "Libraries present (PDF import, photo text recognition)" ;;
    fr:libsok) echo "Bibliothèques présentes (import PDF, reconnaissance de texte)" ;;
    es:libsok) echo "Bibliotecas disponibles (importar PDF, reconocer texto)" ;;
    de:libsfail) echo "Nicht alle Bibliotheken ließen sich laden – PDF-Import bzw. „Foto einlesen“ fehlen dann. pinn. läuft trotzdem; beim nächsten Start des Skripts wird es erneut versucht." ;;
    en:libsfail) echo "Not all libraries could be downloaded – PDF import or “Read photo” will be missing. pinn. still works; the script tries again next time." ;;
    fr:libsfail) echo "Toutes les bibliothèques n'ont pas pu être téléchargées – l'import PDF ou la lecture de photo manqueront. pinn. fonctionne quand même ; le script réessaiera la prochaine fois." ;;
    es:libsfail) echo "No se pudieron descargar todas las bibliotecas – faltará importar PDF o «Leer foto». pinn. funciona igualmente; el script lo volverá a intentar la próxima vez." ;;
    de:sumsneu) echo "Prüfsummen der Bibliotheken gespeichert (pb_public/vendor/SHA256SUMS)" ;;
    en:sumsneu) echo "Library checksums saved (pb_public/vendor/SHA256SUMS)" ;;
    fr:sumsneu) echo "Sommes de contrôle des bibliothèques enregistrées (pb_public/vendor/SHA256SUMS)" ;;
    es:sumsneu) echo "Sumas de verificación de las bibliotecas guardadas (pb_public/vendor/SHA256SUMS)" ;;
    de:sumsok) echo "Bibliotheken unverändert (Prüfsummen stimmen)" ;;
    en:sumsok) echo "Libraries unchanged (checksums match)" ;;
    fr:sumsok) echo "Bibliothèques inchangées (sommes de contrôle correctes)" ;;
    es:sumsok) echo "Bibliotecas sin cambios (sumas de verificación correctas)" ;;
    de:sumsfail) echo "ACHTUNG: Diese Bibliotheken wurden seit der Installation verändert. Wenn du das nicht selbst warst, die genannten Dateien löschen und das Skript erneut starten – sie werden dann frisch in der festen Version geladen:" ;;
    en:sumsfail) echo "WARNING: These libraries have changed since installation. If you didn't do this yourself, delete the listed files and run the script again – they will be downloaded fresh in the pinned version:" ;;
    fr:sumsfail) echo "ATTENTION : ces bibliothèques ont été modifiées depuis l'installation. Si ce n'est pas vous, supprimez les fichiers indiqués et relancez le script – ils seront retéléchargés dans la version fixée :" ;;
    es:sumsfail) echo "ATENCIÓN: estas bibliotecas han cambiado desde la instalación. Si no has sido tú, borra los archivos indicados y vuelve a ejecutar el script; se descargarán de nuevo en la versión fijada:" ;;
    de:backup) echo "Ersetzte Dateien gesichert in" ;;
    en:backup) echo "Replaced files backed up in" ;;
    fr:backup) echo "Fichiers remplacés sauvegardés dans" ;;
    de:placeholder) echo "pb_public/index.html ist nur der Platzhalter aus dem Repository – das Update ist nicht vollständig. Bitte den entpackten Release-Ordner (z. B. pinn-1.39.0) in den Projektordner legen und  sudo sh pinn-*/pinn-setup.sh  ausführen." ;;
    en:placeholder) echo "pb_public/index.html is only the placeholder from the repository – the update is incomplete. Please put the unzipped release folder (e.g. pinn-1.39.0) into the project folder and run  sudo sh pinn-*/pinn-setup.sh" ;;
    fr:placeholder) echo "pb_public/index.html n'est que le fichier de remplacement du dépôt – la mise à jour est incomplète. Placez le dossier de la version décompressé (p. ex. pinn-1.39.0) dans le dossier du projet et lancez  sudo sh pinn-*/pinn-setup.sh" ;;
    es:placeholder) echo "pb_public/index.html es solo el marcador del repositorio – la actualización está incompleta. Coloca la carpeta descomprimida de la versión (p. ej. pinn-1.39.0) en la carpeta del proyecto y ejecuta  sudo sh pinn-*/pinn-setup.sh" ;;
  esac
}

RED='\033[31m'; GREEN='\033[32m'; YELLOW='\033[33m'; BOLD='\033[1m'; NORMAL='\033[0m'
ok()     { printf "${GREEN}✔ %s${NORMAL}\n" "$1"; }
warn()   { printf "${YELLOW}! %s${NORMAL}\n" "$1"; }
fail() { printf "${RED}✘ %s${NORMAL}\n" "$1"; }

echo
printf "${BOLD}pinn. – Setup${NORMAL}  ($PROJECT)\n\n"

# ── 1. Requirements ─────────────────────────────────────────
if [ "$(id -u)" -ne 0 ]; then fail "$(m root)"; exit 1; fi
if ! command -v docker >/dev/null 2>&1; then fail "$(m docker)"; exit 1; fi
CV=$(docker compose version --short 2>/dev/null | sed 's/^v//')
if [ -z "$CV" ]; then fail "$(m compose)"; exit 1; fi
CMAJ=$(echo "$CV" | cut -d. -f1); CMIN=$(echo "$CV" | cut -d. -f2)
if [ "$CMAJ" -lt 2 ] || { [ "$CMAJ" -eq 2 ] && [ "$CMIN" -lt 17 ]; }; then fail "$(m compose) ($CV)"; exit 1; fi
ok "Docker Compose $CV"

# ── 2. Put files into place ─────────────────────────────────
echo "  $(m sort)"
TS=$(date +%Y-%m-%d_%H%M%S)
OLD_DIR="_alt/$TS"
COUNT=0
NEW_LIBS=""   # library files added in this run (for the checksums)
LIST=$(mktemp 2>/dev/null || echo "/tmp/pinn-setup.$$")

# Strip download suffixes: "file (1).js" → "file.js", "x_pb.js" → "x.pb.js", "x.pb.js.txt" → "x.pb.js"
clean_name() {
  echo "$1" | sed -e 's/ ([0-9]*)\././' -e 's/ ([0-9]*)$//' -e 's/\.pb\.js\.txt$/.pb.js/' -e 's/_pb\.js$/.pb.js/'
}
# Target path (relative to the project) for a single loose file – empty = stays where it is
target_of() {
  case "$1" in
    *.pb.js)                         echo "pb_hooks/$1" ;;
    pinn-setup.sh|pinn-pocketbase-update.sh|pinn-maintenance.sh|pinn-wartung.sh|docker-compose.yaml|docker-compose.yml|env.txt|.env) echo "" ;;
    pinn-*.js|calendar-sync.js)      echo "pb_hooks/$1" ;;
    index.html|manifest.json|setupwizard.js|dataexport.js|*.png|*.ico|*.svg|*.webmanifest) echo "pb_public/$1" ;;
    [a-z][a-z].i18n.js)              echo "pb_public/i18n/$1" ;;   # key-based texts (since 1.111.0)
    versionlog.en.js)                echo "pb_public/i18n/$1" ;;   # English version log (since 1.119.1; renamed in 2.0.0)
    pinn.css)                        echo "pb_public/vendor/pinn.css" ;;
    pocketbase_umd.js|pocketbase.umd.js|pocketbase.umd.min.js) echo "pb_public/vendor/pocketbase/pocketbase.umd.js" ;;
    pdf.min.mjs|pdf.worker.min.mjs)  echo "pb_public/vendor/pdfjs/$1" ;;
    weathericons.js|symbols.js|symbols2.js|symbols3.js|scenes.js|banner.js|bannerscenes.js|bannerpicker.js|symbolpicker.js|outlook.js|pullrefresh.js|undo.js|trash.js|clashes.js|quickentry.js|calendartouch.js|tasksteps.js|qrcode.js|invites.js|twofactor.js|extensions.js|extensionapi.js|extensioncard.js|oldnames.js|notices.js|help.js|familypage.js|family.js|timezone.js|shortcuts.js|quickwindows.js|menubar.js|streaks.js|returnkey.js|settingsmenu.js|lists.js|appstart.js|pdfreader.js|documents.js|formwindow.js|contracts.js|savings.js|pantry2.js|pantry.js|funds.js|finance.js|bankimport.js|calendaraccount.js|calendarservice.js|settings.js|autodark.js|winterlook.js|versionlog.js|errorlog.js|devices.js|unlock.js|menulock.js|resume.js|backups.js|versioncheck.js|views.js|events.js|smarthome.js|tasks.js|rotation.js|household.js|taskdata.js|trips.js|appbadge.js|taskextras.js|offline.js|recipes.js|recipeactions.js|shoppinginput.js|shoppinglists.js|receipts.js|recipeplus.js|cookmode.js|shopping.js|recipeamounts.js|recipeframe.js|recipedialog.js|recipeparser.js|mealplan.js|calendarview.js|calendarlanes.js|timewheel.js|kidsdata.js|member.js|profilepicture.js|members.js|wastecalendar.js|holidays.js|residence.js|weather.js|calendarfile.js|eventdetails.js|timelayout.js|icsparser.js|calendarsources.js|areas.js|familysync.js|overviewsettings.js|birthdays.js|weathertile.js|birthdayparty.js|familytile.js|overview.js|langsettings.js|standardnames.js|design.js|persist.js|merge.js|recipeimages.js|uistate.js|state.js|profiles.js|account.js|login.js|mainadmin.js|export.js|setupstart.js|familyadmin.js|dashboardaccount.js|dashboardsession.js|pinentry.js|profilepicker.js|dashboardbackground.js|dashboard.js|loginscreen.js|keyboard.js|tabarrows.js|apikeys.js|vocab.js|servermessages.js|serveraccess.js|alerts.js|user.js|connection.js|popups.js|basics.js|region.js|idlemode.js|storagemove.js|languages.js|textcore.js) echo "pb_public/js/$1" ;;   # app parts split out of index.html
    fonts.css|winterlook.css|weather.css|weathericons.css|symbolcolors.css|banner.css|tabarrows.css|darkcolors.css|familytile.css|familypage.css|residence.css|overview.css|dashboard.css|celebrations.css|savings.css|documents.css|family.css|shortcuts.css|menubar.css|streaks.css|settingsmenu.css|calendarlanes.css|pullrefresh.css|comfort.css|timewheel.css|notices.css|emergency.css|vehicles.css|contracts.css|lists.css|cooking.css|finance.css|sidebar.css|settings.css|mobile.css|base.css|bell.css|terminal.css|help.css|powersave.css|supplement.css) echo "pb_public/css/$1" ;;   # app styles split out of index.html
    *.woff2)                         echo "pb_public/fonts/$1" ;;
    Caddyfile)                       echo "caddy/Caddyfile" ;;
    *) echo "" ;;
  esac
}
# The index.html at the top of releases up to 2.7.0 is only a placeholder – recognised by its marker
placeholder() { grep -q 'pinn-repo-placeholder' "$1" 2>/dev/null; }

# Move one file to its target (relative to the project); an existing different file goes to _alt/
take_over() {   # take_over <source> <target> <name shown in the output>
  SRC="$1"; DEST="$2"
  [ "$SRC" = "./$DEST" ] && return 0
  mkdir -p "$(dirname "$DEST")"
  if [ -f "$DEST" ]; then
    if cmp -s "$SRC" "$DEST"; then rm -f "$SRC"; return 0; fi
    mkdir -p "$OLD_DIR/$(dirname "$DEST")"
    mv "$DEST" "$OLD_DIR/$DEST"
  fi
  mv "$SRC" "$DEST"
  case "$DEST" in pb_public/vendor/pdfjs/*|pb_public/vendor/tesseract/*) NEW_LIBS="$NEW_LIBS $DEST" ;; esac
  echo "    $3 → $DEST"
  COUNT=$((COUNT + 1))
}

# A single loose file (project folder, "neu", or the top level of a release folder)
sort_file() {
  SRC="$1"
  [ -f "$SRC" ] || return 0
  BASE=$(basename "$SRC")
  NAME=$(clean_name "$BASE")
  if [ "$NAME" = "index.html" ] && placeholder "$SRC"; then
    # placeholder: never install it; remove it from release folders, leave it in a git checkout
    [ "$(dirname "$SRC")" = "." ] || rm -f "$SRC"
    return 0
  fi
  DEST=$(target_of "$NAME")
  if [ -z "$DEST" ]; then
    # belongs into the project folder itself (e.g. docker-compose.yaml from "neu")
    [ "$(dirname "$SRC")" = "." ] && [ "$BASE" = "$NAME" ] && return 0
    DEST="$NAME"
  fi
  take_over "$SRC" "$DEST" "$BASE"
}

# >>> carved add-ons
# Functions that left pinn. as add-ons (since 1.172.0, list CARVED in pb_hooks/pinn-addons.js). An installation that still has
# the old file of such a function gets the add-on right away from the same release folder (addons/<id>/) – BEFORE the files of the
# core are replaced, so nothing is missing for a moment and no download from GitHub is needed. Installed: the files of
# addons/<id>/pb_hooks and pb_public at the same paths (the old core file goes to _alt/ as usual), the manifest as
# pb_hooks/addons/<id>.json and a copy for the Docker image (pb_data/pinn_addons/files/<id>/). pinn. takes the
# add-on over switched on at its next start. Nothing happens if the add-on is installed already (its manifest is there, also
# under its former ID or in the former folder pb_hooks/erweiterungen/) – its updates come through Settings → Add-ons.
# Entries: <id>[/<former id>]:<old file of the core>[@<text that file contained>] (English IDs since 2.0.2, stage G). The folder of
# the release is addons/<id>, or addons/<former id> while the add-on is not adapted yet – it is installed under the ID of its folder.
CARVED="board/pinnwand:pb_public/js/pinnwand.js chat:pb_public/js/chat.js voice/sprache:pb_hooks/pinn-sprache.js review/rueckblick:pb_public/js/ausblick.js@abRenderYear school/schule:pb_public/js/familie.js@skPaneHtml pets/haustiere:pb_hooks/haustiere.pb.js vehicles/fahrzeuge:pb_public/js/fahrzeuge.js location/ortung:pb_hooks/ortung.pb.js lending/ausleihe:pb_hooks/ausleihe.pb.js polls/abstimmung:pb_hooks/abstimmung.pb.js kids/kinder:pb_public/js/sterne.js health/gesundheit:pb_hooks/gesundheit.pb.js home/zuhause:pb_public/js/zuhause.js security/sicherheit:pb_hooks/sicherheit.pb.js"
take_over_addons() {   # take_over_addons <release folder>
  AQ="$1"
  [ -d "$AQ/addons" ] || return 0
  for E in $CARVED; do
    AIDS=${E%%:*}; AID=${AIDS%%/*}; AFORMER=${AIDS#*/}; AREST=${E#*:}; AFILE=${AREST%%@*}; AMARK=""
    case "$AREST" in *@*) AMARK=${AREST#*@} ;; esac
    [ -f "pb_hooks/addons/$AID.json" ] && continue
    [ -f "pb_hooks/erweiterungen/$AID.json" ] && continue
    [ -f "pb_hooks/addons/$AFORMER.json" ] && continue
    [ -f "pb_hooks/erweiterungen/$AFORMER.json" ] && continue
    [ -f "$AFILE" ] || continue
    if [ -n "$AMARK" ]; then grep -q "$AMARK" "$AFILE" 2>/dev/null || continue; fi
    if [ ! -f "$AQ/addons/$AID/addon.json" ]; then
      [ -f "$AQ/addons/$AFORMER/addon.json" ] || continue
      AID=$AFORMER
    fi
    for AT in pb_hooks pb_public; do
      [ -d "$AQ/addons/$AID/$AT" ] || continue
      find "$AQ/addons/$AID/$AT" -type f | sort | while IFS= read -r f; do
        AREL=${f#"$AQ/addons/$AID/"}
        case "$(basename "$AREL")" in .DS_Store|._*|Thumbs.db) continue ;; esac
        if [ -d pb_data ]; then mkdir -p "pb_data/pinn_addons/files/$AID/$(dirname "$AREL")" && cp "$f" "pb_data/pinn_addons/files/$AID/$AREL"; fi
        take_over "$f" "$AREL" "addons/$AID/$AREL"
      done
    done
    mkdir -p pb_hooks/addons
    cp "$AQ/addons/$AID/addon.json" "pb_hooks/addons/$AID.json"
    if [ -d pb_data ]; then mkdir -p "pb_data/pinn_addons/files/$AID/pb_hooks/addons" && cp "$AQ/addons/$AID/addon.json" "pb_data/pinn_addons/files/$AID/pb_hooks/addons/$AID.json"; fi
    ok "$(m addon) $AID"
  done
}
# <<< carved add-ons

# A whole release folder: loose top-level files as above, then the folders pb_hooks/, pb_public/
# and caddy/Caddyfile 1:1 at the same relative path. Anything else (.github, tests …) is not installed –
# except the add-ons that left the core (take_over_addons above, since 1.172.0).
sort_package() {   # sort_package <folder>
  PK="$1"
  [ -d "$PK" ] || return 0
  take_over_addons "$PK"
  for f in "$PK"/*; do
    [ -f "$f" ] || continue
    sort_file "$f"
  done
  : > "$LIST"
  [ -d "$PK/pb_hooks" ]  && find "$PK/pb_hooks"  -type f >> "$LIST"
  [ -d "$PK/pb_public" ] && find "$PK/pb_public" -type f >> "$LIST"
  [ -f "$PK/caddy/Caddyfile" ] && echo "$PK/caddy/Caddyfile" >> "$LIST"
  sort -o "$LIST" "$LIST"
  while IFS= read -r f; do
    [ -f "$f" ] || continue
    REL=${f#"$PK"/}
    B=$(basename "$REL"); D=$(dirname "$REL")
    case "$B" in .DS_Store|._*|Thumbs.db|*.part) rm -f "$f"; continue ;; esac
    N=$(clean_name "$B")
    take_over "$f" "$D/$N" "$REL"
  done < "$LIST"
  # Repository leftovers that don't belong on the NAS, then the (now empty) folders
  rm -rf "$PK/.github" "$PK/.gitignore" "$PK/.gitattributes" "$PK/__MACOSX"
  # The sources of index.html (src/) are not needed on the NAS – a git checkout keeps them
  [ -d "$PK/.git" ] || rm -rf "$PK/src"
  find "$PK" -depth -type d 2>/dev/null | while IFS= read -r d; do rmdir "$d" 2>/dev/null; done
}

# Loose files in the project folder and in "neu"
for f in ./* ./neu/*; do
  [ -f "$f" ] || continue
  sort_file "$f"
done
rmdir neu 2>/dev/null
# Release folders: if started from one, only that one; otherwise every release folder found
if [ -n "$OWN_FOLDER" ]; then
  sort_package "./$OWN_FOLDER"
else
  for d in ./pinn-main ./pinn-master ./pinn-[0-9]* ./pinn-v[0-9]*; do
    [ -d "$d" ] || continue
    sort_package "$d"
  done
fi
rm -f "$LIST"
# Hook files already in pb_hooks, but with a download suffix
for f in pb_hooks/*; do
  [ -f "$f" ] || continue
  B=$(basename "$f"); N=$(clean_name "$B")
  [ "$B" = "$N" ] && continue
  if [ -f "pb_hooks/$N" ]; then mkdir -p "$OLD_DIR/pb_hooks"; mv "pb_hooks/$N" "$OLD_DIR/pb_hooks/$N"; fi
  mv "$f" "pb_hooks/$N"; echo "    pb_hooks/$B → pb_hooks/$N"; COUNT=$((COUNT + 1))
done
if [ "$COUNT" -gt 0 ]; then ok "$COUNT $(m sorted)"; else ok "$(m nothing)"; fi
# >>> obsolete files
# Files that an earlier version installed and the app no longer uses (since 1.102.1). They are MOVED to
# _alt/<date>/ (not deleted), so nothing is lost. Only the exact paths in this list are touched – never
# data folders. A file that the installed pb_public/index.html still loads is always kept, and nothing
# happens if there is no index.html. Add a path here whenever a file is renamed or removed in a release
# (the repository checks keep this list from ever naming a file the app still needs).
#   pb_public/js/push.js  – renamed to js/mitteilungen.js in 1.95.1 (ad blockers blocked the old name)
#   pb_public/lang/*.js   – the old dictionaries, replaced by the text keys in pb_public/i18n/ (removed in 1.119.3)
#   since 2.0.0: the German file names of pinn. (app parts, styles, hooks, set-up wizard and data export) – they got English
#   names. The old *.pb.js MUST go, otherwise PocketBase would register their routes twice. The old helper modules
#   pb_hooks/pinn-<old name>.js stay as small forwarding files for add-ons and are not on this list.
OBSOLETE="pb_public/js/push.js pb_public/lang/en.js pb_public/lang/fr.js pb_public/lang/es.js pb_public/lang/it.js pb_public/lang/pt.js pb_public/lang/zh.js pb_public/lang/ja.js pb_public/lang/ko.js pb_public/js/anmeldemaske.js pb_public/js/anmeldung.js pb_public/js/ansichten.js pb_public/js/aufgaben.js pb_public/js/aufgabendaten.js pb_public/js/aufgabenextras.js pb_public/js/ausblick.js pb_public/js/bannerwahl.js pb_public/js/bedienzustand.js pb_public/js/benutzer.js pb_public/js/bereiche.js pb_public/js/buchungsimport.js pb_public/js/dashboardhintergrund.js pb_public/js/dashboardkonto.js pb_public/js/dashboardsitzung.js pb_public/js/dokumente.js pb_public/js/dunkelzeit.js pb_public/js/einkauf.js pb_public/js/einkaufseingabe.js pb_public/js/einkaufslisten.js pb_public/js/einrichten.js pb_public/js/einstellungen.js pb_public/js/einstellungsmenue.js pb_public/js/entsperren.js pb_public/js/erweiterungen.js pb_public/js/erweiterungskarte.js pb_public/js/essenplanen.js pb_public/js/exportieren.js pb_public/js/familie.js pb_public/js/familienkachel.js pb_public/js/familiensync.js pb_public/js/familienverwalten.js pb_public/js/fehlerprotokoll.js pb_public/js/feiertage.js pb_public/js/finanzen.js pb_public/js/formfenster.js pb_public/js/fortsetzen.js pb_public/js/geburtstage.js pb_public/js/geburtstagsfeier.js pb_public/js/geraete.js pb_public/js/grundlagen.js pb_public/js/hauptadminseite.js pb_public/js/haushalt.js pb_public/js/hilfe.js pb_public/js/hinweise.js pb_public/js/kalenderansicht.js pb_public/js/kalenderbahnen.js pb_public/js/kalenderdatei.js pb_public/js/kalenderkonto.js pb_public/js/kalenderquellen.js pb_public/js/kassen.js pb_public/js/kassenbon.js pb_public/js/kinderdaten.js pb_public/js/kochmodus.js pb_public/js/konto.js pb_public/js/kurzbefehle.js pb_public/js/kurzfenster.js pb_public/js/listen.js pb_public/js/menueleiste.js pb_public/js/menuesperre.js pb_public/js/mitglied.js pb_public/js/mitglieder.js pb_public/js/mitteilungen.js pb_public/js/muellkalender.js pb_public/js/pdflesen.js pb_public/js/pineingabe.js pb_public/js/profilauswahl.js pb_public/js/profilbild.js pb_public/js/profilverwaltung.js pb_public/js/reihum.js pb_public/js/reisen.js pb_public/js/rezeptaktionen.js pb_public/js/rezeptbild.js pb_public/js/rezeptbilder.js pb_public/js/rezeptdialog.js pb_public/js/rezepte.js pb_public/js/rezeptmengen.js pb_public/js/rezeptparser.js pb_public/js/rezeptplus.js pb_public/js/ruhemodus.js pb_public/js/schnittstelle.js pb_public/js/serien.js pb_public/js/serverzugriff.js pb_public/js/sicherungen.js pb_public/js/sparen.js pb_public/js/speichern.js pb_public/js/sprache.js pb_public/js/sprachen.js pb_public/js/standardnamen.js pb_public/js/symbole.js pb_public/js/symbole2.js pb_public/js/symbole3.js pb_public/js/symbolwahl.js pb_public/js/szenen.js pb_public/js/tabpfeile.js pb_public/js/tastatur.js pb_public/js/termindetails.js pb_public/js/termine.js pb_public/js/textkern.js pb_public/js/uebersicht.js pb_public/js/uebersichteinstellungen.js pb_public/js/verbindung.js pb_public/js/versionslog.js pb_public/js/versionspruefung.js pb_public/js/vertraege.js pb_public/js/vorrat.js pb_public/js/vorrat2.js pb_public/js/wetter.js pb_public/js/wetterkachel.js pb_public/js/wetterlogos.js pb_public/js/winterzeit.js pb_public/js/wohnort.js pb_public/js/zeit.js pb_public/js/zeitleiste.js pb_public/js/zeitrad.js pb_public/js/zuruecktaste.js pb_public/js/zusammenfuehren.js pb_public/js/zustand.js pb_public/css/basis.css pb_public/css/dokumente.css pb_public/css/dunkelfarbe.css pb_public/css/einstellungen.css pb_public/css/einstellungsmenue.css pb_public/css/energiesparen.css pb_public/css/ergaenzung.css pb_public/css/fahrzeuge.css pb_public/css/familie.css pb_public/css/familienkachel.css pb_public/css/finanzen.css pb_public/css/glocke.css pb_public/css/haustierewetter.css pb_public/css/hilfe.css pb_public/css/hinweise.css pb_public/css/kalenderbahnen.css pb_public/css/kinderaufgaben.css pb_public/css/kochen.css pb_public/css/kurzbefehle.css pb_public/css/listen.css pb_public/css/menueleiste.css pb_public/css/mobil.css pb_public/css/notfall.css pb_public/css/seitenleiste.css pb_public/css/serien.css pb_public/css/sparen.css pb_public/css/symbolfarbe.css pb_public/css/tabpfeile.css pb_public/css/uebersicht.css pb_public/css/vertraege.css pb_public/css/wetterlogos.css pb_public/css/winterzeit.css pb_public/css/wohnort.css pb_public/css/zeitrad.css pb_hooks/aufgaben.pb.js pb_hooks/ausblick.pb.js pb_hooks/benutzer.pb.js pb_hooks/bereiche.pb.js pb_hooks/dokumente.pb.js pb_hooks/einrichtung.pb.js pb_hooks/erweiterungen.pb.js pb_hooks/familie-geburtstag.pb.js pb_hooks/finanzen.pb.js pb_hooks/geburtstage.pb.js pb_hooks/hinweise.pb.js pb_hooks/kalender.pb.js pb_hooks/karte.pb.js pb_hooks/kassen.pb.js pb_hooks/ki.pb.js pb_hooks/kinderschutz.pb.js pb_hooks/kurse.pb.js pb_hooks/muell.pb.js pb_hooks/netz.pb.js pb_hooks/packliste.pb.js pb_hooks/protokoll.pb.js pb_hooks/rezepte.pb.js pb_hooks/sitzungen.pb.js pb_hooks/vertraege.pb.js pb_hooks/vorrat.pb.js pb_hooks/zeit.pb.js pb_hooks/zuhause.pb.js pb_public/einrichtung.js pb_public/datenexport.js pb_public/i18n/versionslog.en.js"
MOVED=0
if [ -f pb_public/index.html ]; then
  for f in $OBSOLETE; do
    [ -f "$f" ] || continue
    grep -qF "${f#pb_public/}" pb_public/index.html && continue
    mkdir -p "$OLD_DIR/$(dirname "$f")"
    mv "$f" "$OLD_DIR/$f" || continue
    echo "    $f → $OLD_DIR/$f"
    MOVED=$((MOVED + 1))
  done
fi
# <<< obsolete files
rmdir pb_public/lang 2>/dev/null   # the folder of the old dictionaries, once it is empty (since 1.119.3)
[ "$MOVED" -gt 0 ] && ok "$MOVED $(m cleaned)"
[ -d "$OLD_DIR" ] && echo "  $(m backup) $OLD_DIR"

if [ ! -f docker-compose.yaml ] && [ ! -f docker-compose.yml ]; then fail "$(m nocompose)"; exit 1; fi
# The placeholder must never be the installed app
if placeholder pb_public/index.html; then fail "$(m placeholder)"; exit 1; fi

# ── 3. Folders and basic files ──────────────────────────────
mkdir -p pb_data pb_public/i18n pb_public/vendor/pocketbase pb_public/vendor/pdfjs pb_public/vendor/tesseract pb_hooks \
         caddy/data caddy/config konfig backups wartung traccar/data traccar/logs tailscale
chmod 700 konfig backups wartung 2>/dev/null
ok "$(m dirs)"

if [ ! -f .env ]; then
  if [ -f env.txt ]; then cp env.txt .env; else : > .env; fi
  chmod 600 .env
  ok "$(m env)"
fi

if [ ! -f caddy/Caddyfile ]; then
  cat > caddy/Caddyfile <<'CADDY'
# pinn. – Caddy (HTTPS via DuckDNS). Subdomain and token come from the setup in pinn.
{
	auto_https disable_redirects
}

{$DUCKDNS_SUBDOMAIN}.duckdns.org {
	tls {
		dns duckdns {$DUCKDNS_TOKEN}
		resolvers 1.1.1.1 9.9.9.9
	}
	encode zstd gzip
	reverse_proxy pocketbase:80
}
CADDY
fi

# Libraries for PDF import (pdf.js) and "read photo" (Tesseract) – self-hosted on the NAS so that
# pinn. never loads code from third-party servers. If they are missing (new installation), the
# script downloads them once. Files that are already there are left untouched.
# Pinned versions (since 1.38.1): npm versions are immutable – exactly this file is always
# downloaded, never a newer one automatically. Only enter new versions here on purpose.
PDFJS_VERSION=4.10.38
TESSERACT_VERSION=5.1.1
TESSERACT_CORE_VERSION=5.1.1
TESSERACT_DEU_VERSION=1.0.0
fetch_lib() {  # fetch_lib <URL> <target>
  [ -s "$2" ] && return 0
  mkdir -p "$(dirname "$2")"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --proto '=https' --retry 2 --connect-timeout 15 -o "$2.part" "$1" 2>/dev/null
  else
    wget -q -T 30 -O "$2.part" "$1" 2>/dev/null
  fi
  if [ -s "$2.part" ]; then mv "$2.part" "$2"; NEW_LIBS="$NEW_LIBS $2"; return 0; fi
  rm -f "$2.part"; return 1
}
V=pb_public/vendor
CDN=https://cdn.jsdelivr.net/npm
if [ ! -s "$V/pdfjs/pdf.min.mjs" ] || [ ! -s "$V/pdfjs/pdf.worker.min.mjs" ] || [ ! -s "$V/tesseract/tesseract.min.js" ] \
   || [ ! -s "$V/tesseract/worker.min.js" ] || [ ! -s "$V/tesseract/lang/deu.traineddata.gz" ]; then
  echo "  $(m libs)"
  LF=0
  fetch_lib "$CDN/pdfjs-dist@$PDFJS_VERSION/build/pdf.min.mjs"        "$V/pdfjs/pdf.min.mjs"        || LF=1
  fetch_lib "$CDN/pdfjs-dist@$PDFJS_VERSION/build/pdf.worker.min.mjs" "$V/pdfjs/pdf.worker.min.mjs" || LF=1
  fetch_lib "$CDN/tesseract.js@$TESSERACT_VERSION/dist/tesseract.min.js" "$V/tesseract/tesseract.min.js" || LF=1
  fetch_lib "$CDN/tesseract.js@$TESSERACT_VERSION/dist/worker.min.js"    "$V/tesseract/worker.min.js"    || LF=1
  for c in tesseract-core tesseract-core-simd tesseract-core-lstm tesseract-core-simd-lstm; do
    fetch_lib "$CDN/tesseract.js-core@$TESSERACT_CORE_VERSION/$c.wasm.js" "$V/tesseract/core/$c.wasm.js" || LF=1
  done
  for c in tesseract-core-relaxedsimd tesseract-core-relaxedsimd-lstm; do   # newer versions only
    fetch_lib "$CDN/tesseract.js-core@$TESSERACT_CORE_VERSION/$c.wasm.js" "$V/tesseract/core/$c.wasm.js" || true
  done
  fetch_lib "$CDN/@tesseract.js-data/deu@$TESSERACT_DEU_VERSION/4.0.0_best_int/deu.traineddata.gz" "$V/tesseract/lang/deu.traineddata.gz" || LF=1
  if [ "$LF" -eq 0 ]; then ok "$(m libsok)"; else warn "$(m libsfail)"; fi
else
  ok "$(m libsok)"
fi

# Library checksums (pb_public/vendor/SHA256SUMS): the first run records what every file looks
# like; newly downloaded files are added. Every later run (including updates via the button)
# checks whether anything has changed since – if so, a warning is shown.
SUMS="$V/SHA256SUMS"
if command -v sha256sum >/dev/null 2>&1; then
  touch "$SUMS"; chmod 644 "$SUMS" 2>/dev/null
  NEW_ENTRY=0
  # newly downloaded or newly installed files: replace the old entry
  for f in $NEW_LIBS; do
    [ -s "$f" ] || continue
    awk -v p="$f" '$2 != p' "$SUMS" > "$SUMS.tmp" && mv "$SUMS.tmp" "$SUMS"
    sha256sum "$f" >> "$SUMS"; NEW_ENTRY=1
  done
  # existing files without an entry yet (existing installations on their first run)
  for f in $(find "$V/pdfjs" "$V/tesseract" -type f ! -name '*.part' 2>/dev/null | sort); do
    awk -v p="$f" '$2 == p { found=1 } END { exit found ? 0 : 1 }' "$SUMS" && continue
    sha256sum "$f" >> "$SUMS"; NEW_ENTRY=1
  done
  # remove entries for files that no longer exist
  awk '{ print $2 }' "$SUMS" | while read -r f; do
    [ -f "$f" ] || { awk -v p="$f" '$2 != p' "$SUMS" > "$SUMS.tmp" && mv "$SUMS.tmp" "$SUMS"; }
  done
  [ "$NEW_ENTRY" -eq 1 ] && ok "$(m sumsneu)"
  if [ -s "$SUMS" ]; then
    CHANGED=$(sha256sum -c "$SUMS" 2>/dev/null | grep -v ': OK$' | sed 's/: .*$//')
    if [ -z "$CHANGED" ]; then
      ok "$(m sumsok)"
    else
      warn "$(m sumsfail)"
      for f in $CHANGED; do echo "    $f"; done
    fi
  fi
fi

# Report missing helper modules (loaded via require())
MISSING=""
for mod in $(grep -ho 'require(`${__hooks}/[^`]*`)' pb_hooks/*.pb.js pb_hooks/*.js 2>/dev/null \
           | sed 's/.*__hooks}\/\([^`]*\)`)/\1/' | sort -u); do
  [ -f "pb_hooks/$mod" ] || MISSING="$MISSING $mod"
done
if [ -n "$MISSING" ]; then
  warn "$(m hooks)"
  for mod in $MISSING; do echo "    $mod"; done
fi

# ── 4. Start ────────────────────────────────────────────────
# The former container "backup" has been merged into the container "wartung" – remove the old one,
# otherwise it would keep backing up and delete older weekly backups.
if ! grep -q 'container_name: backup' docker-compose.yaml 2>/dev/null; then
  docker rm -f backup >/dev/null 2>&1
fi
echo "  $(m start)"
if ! docker compose up -d --build; then fail "$(m startfail)"; exit 1; fi
# PocketBase reads pb_hooks only at startup: restart once after new files
if [ "$COUNT" -gt 0 ]; then docker restart pocketbase >/dev/null 2>&1; fi

echo "  $(m wait)"
RUNNING=0
for i in $(seq 1 90); do
  if docker exec pocketbase wget -qO- http://127.0.0.1:80/api/health >/dev/null 2>&1; then RUNNING=1; break; fi
  sleep 2
done
if [ "$RUNNING" -ne 1 ]; then fail "$(m noresp)"; exit 1; fi
ok "$(m running)"

# ── 5. What's next? ─────────────────────────────────────────
IP=$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -1)
[ -z "$IP" ] && IP=$(hostname -I 2>/dev/null | awk '{print $1}')
[ -z "$IP" ] && IP="<NAS-IP>"
ADDR=""
# set-up finished? (konfig/setup.json since 2.0.0, konfig/einrichtung.json with "fertig" before)
if { [ -f konfig/setup.json ] && grep -q '"finished": *true' konfig/setup.json; } \
   || { [ -f konfig/einrichtung.json ] && grep -q '"fertig": *true' konfig/einrichtung.json; }; then
  ADDR=$(grep -o "^export PINN_ADRESSE='[^']*'" konfig/pinn.env 2>/dev/null | sed "s/^export PINN_ADRESSE='\(.*\)'$/\1/")
fi

echo
echo "  ─────────────────────────────────────────────────────"
if [ -n "$ADDR" ]; then
  printf "  $(m done)\n\n      ${BOLD}%s${NORMAL}\n\n" "$ADDR"
  printf "  $(m local)  http://%s:8090\n" "$IP"
else
  printf "  $(m next1)\n\n      ${BOLD}http://%s:8090${NORMAL}\n\n" "$IP"
  echo "  $(m next2)"
  echo "  $(m next3)"
fi
echo "  ─────────────────────────────────────────────────────"
echo
