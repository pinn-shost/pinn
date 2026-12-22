#!/bin/sh
# ─────────────────────────────────────────────────────────────
#  pinn. – PocketBase update (run by hand on the NAS via SSH)
#
#  What it does:
#   1. Reads the current PocketBase version from docker-compose.yaml ("x-pocketbase-version").
#   2. Asks for the new version (or takes it as the first argument) and checks that it exists on GitHub.
#   3. Backs up pb_data, pb_hooks, pb_public, konfig, caddy, docker-compose.yaml and .env
#      to backups/pinn_YYYY-MM-DD_HHMM_vor-pocketbase.tar.gz (databases copied while pinn. is stopped).
#   4. Writes the new version into docker-compose.yaml, builds the image and starts the container "pocketbase".
#   5. Waits for /api/health and shows error lines from the log (hooks that failed to load etc.).
#   6. If something went wrong: offers to go back to the old version (old docker-compose.yaml + rebuild).
#
#  Usage (in the project folder, i.e. the folder with docker-compose.yaml):
#     sudo sh pinn-pocketbase-update.sh            asks for the version
#     sudo sh pinn-pocketbase-update.sh 0.41.0     update to 0.41.0
#     sudo sh pinn-pocketbase-update.sh --check    only check the running version (health + log), change nothing
#
#  Not for image operation (Portainer stack): there PocketBase comes with the pinn image.
# ─────────────────────────────────────────────────────────────

set -u
umask 077

# Project folder = folder of this script, unless PINN_PROJEKT is set
P=${PINN_PROJEKT:-$(cd "$(dirname "$0")" && pwd)}
C="$P/docker-compose.yaml"
B="$P/backups"
PB=${PINN_PB_CONTAINER:-pocketbase}
PORT=${PINN_PB_PORT:-8090}
WAIT=${PINN_PB_WARTEN:-120}

red()  { printf '\033[31m%s\033[0m\n' "$*"; }
green(){ printf '\033[32m%s\033[0m\n' "$*"; }
yellow() { printf '\033[33m%s\033[0m\n' "$*"; }
abort() { red "Abbruch: $*"; exit 1; }

ask() {  # ask <text> -> 0 for yes
  printf '%s [j/n] ' "$1"
  read -r A || return 1
  case "$A" in j|J|ja|Ja|JA|y|Y|yes) return 0 ;; *) return 1 ;; esac
}

# ── Preconditions ────────────────────────────────────────────
[ -f "$C" ] || abort "docker-compose.yaml nicht gefunden in $P – das Skript gehört in den pinn-Ordner (neben docker-compose.yaml)."
command -v docker >/dev/null 2>&1 || abort "Docker ist nicht installiert oder nicht im Pfad."
docker info >/dev/null 2>&1 || abort "Kein Zugriff auf Docker – bitte mit sudo starten: sudo sh pinn-pocketbase-update.sh"
if docker compose version >/dev/null 2>&1; then DC="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then DC="docker-compose"
else abort "Weder „docker compose“ noch „docker-compose“ gefunden."; fi
cd "$P" || abort "Ordner $P nicht erreichbar."

# Current version from the YAML anchor line: x-pocketbase-version: &pb-version "0.40.3"
read_version() {
  sed -n 's/^x-pocketbase-version:[^"]*"\([^"]*\)".*/\1/p' "$C" | head -n 1
}
OLD=$(read_version)
[ -n "$OLD" ] || abort "Die Zeile „x-pocketbase-version“ fehlt in docker-compose.yaml (pinn. älter als 1.100?)."

valid() { echo "$1" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'; }

# Version comparison: 0 if $1 < $2 (number by number)
older() {
  [ "$1" = "$2" ] && return 1
  K=$(printf '%s\n%s\n' "$1" "$2" | sort -t. -k1,1n -k2,2n -k3,3n | head -n 1)
  [ "$K" = "$1" ]
}

# Health check of the running container
healthy() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsS -m 5 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1
  elif command -v wget >/dev/null 2>&1; then
    wget -q -T 5 -O /dev/null "http://127.0.0.1:$PORT/api/health" 2>/dev/null
  else
    docker exec "$PB" wget -qO- http://127.0.0.1:80/api/health >/dev/null 2>&1
  fi
}

wait_ready() {  # waits up to $WAIT seconds for /api/health
  N=0
  printf 'Warte auf PocketBase '
  while [ "$N" -lt "$WAIT" ]; do
    if healthy; then echo " ok"; return 0; fi
    # container gone (crash loop) -> no point in waiting longer
    Z=$(docker inspect -f '{{.State.Status}}' "$PB" 2>/dev/null)
    if [ "$Z" = "exited" ] || [ "$Z" = "dead" ]; then echo; return 1; fi
    printf '.'; sleep 3; N=$((N + 3))
  done
  echo; return 1
}

# Shows error lines from the log since $1 (e.g. "5m" or a timestamp); returns 0 if there were none
check_log() {
  L=$(docker logs --since "$1" "$PB" 2>&1)
  F=$(echo "$L" | grep -iE 'error|fehler|fehlgeschlagen|failed|panic|exception|cannot|unable|undefined|not a function|SyntaxError|TypeError|ReferenceError' \
      | grep -viE 'level=info|0 error|errors?: *0|ohne fehler' | head -n 40)
  if [ -n "$F" ]; then
    yellow "Auffällige Zeilen im Log von „$PB“:"
    echo "$F" | sed 's/^/   /'
    return 1
  fi
  green "Keine Fehler im Log von „$PB“."
  return 0
}

running_version() {
  docker exec "$PB" pocketbase --version 2>/dev/null | sed -n 's/.*version \([0-9][0-9.]*\).*/\1/p' | head -n 1
}

# ── Only check ───────────────────────────────────────────────
if [ "${1:-}" = "--check" ] || [ "${1:-}" = "pruefen" ]; then
  echo "PocketBase laut docker-compose.yaml: $OLD · läuft: $(running_version || echo '?')"
  OK=0
  if healthy; then green "PocketBase antwortet (/api/health)."; else red "PocketBase antwortet nicht auf Port $PORT."; OK=1; fi
  check_log 30m || OK=1
  exit $OK
fi

# ── Target version ───────────────────────────────────────────
echo "pinn. – PocketBase-Update"
echo "Projektordner:        $P"
echo "Aktuelle Version:     $OLD"
NEW=${1:-}
if [ -z "$NEW" ]; then
  echo "Neue Versionen: https://github.com/pocketbase/pocketbase/releases"
  printf 'Neue Version (z. B. 0.41.0): '
  read -r NEW || NEW=""
fi
NEW=$(echo "$NEW" | sed 's/^[vV]//; s/[[:space:]]//g')
valid "$NEW" || abort "„$NEW“ ist keine gültige Versionsnummer (Form 0.41.0)."
[ "$NEW" = "$OLD" ] && { yellow "Version $NEW ist schon eingetragen – nichts zu tun. (Nur prüfen: sudo sh pinn-pocketbase-update.sh --check)"; exit 0; }

if older "$NEW" "$OLD"; then
  yellow "Achtung: $NEW ist ÄLTER als $OLD. Ein Rückschritt kann die Datenbank unlesbar machen."
  ask "Trotzdem fortfahren?" || abort "auf Wunsch abgebrochen."
fi
OLD_MINOR=$(echo "$OLD" | cut -d. -f1-2); NEW_MINOR=$(echo "$NEW" | cut -d. -f1-2)
if [ "$OLD_MINOR" != "$NEW_MINOR" ]; then
  yellow "Großer Sprung ($OLD_MINOR → $NEW_MINOR): PocketBase ändert dabei manchmal Funktionen, die die Hooks von pinn. benutzen."
  yellow "Vorher die Hinweise lesen: https://github.com/pocketbase/pocketbase/releases/tag/v$NEW"
fi

# Does the release exist? (only if the NAS has curl/wget; the build would fail later anyway)
URL="https://github.com/pocketbase/pocketbase/releases/download/v$NEW/checksums.txt"
FOUND=""
if command -v curl >/dev/null 2>&1; then curl -fsSL -m 20 -o /dev/null "$URL" 2>/dev/null && FOUND=1 || FOUND=0
elif command -v wget >/dev/null 2>&1; then wget -q -T 20 -O /dev/null "$URL" 2>/dev/null && FOUND=1 || FOUND=0; fi
[ "$FOUND" = 0 ] && abort "PocketBase $NEW gibt es auf GitHub nicht (oder kein Internet). Nummer prüfen."

ask "PocketBase von $OLD auf $NEW umstellen? pinn. ist dabei ein paar Minuten nicht erreichbar." || abort "auf Wunsch abgebrochen."

# ── Backup ───────────────────────────────────────────────────
mkdir -p "$B"
TS=$(date +%Y-%m-%d_%H%M)
BACKUP="$B/pinn_${TS}_vor-pocketbase.tar.gz"
[ -e "$BACKUP" ] && BACKUP="$B/pinn_${TS}_vor-pocketbase-$(date +%S).tar.gz"
cp -p "$C" "$C.vor-$NEW" || abort "Kopie von docker-compose.yaml konnte nicht angelegt werden."

echo "PocketBase wird für die Sicherung angehalten …"
docker stop -t 30 "$PB" >/dev/null 2>&1
LIST=""
for X in pb_data pb_public pb_hooks konfig caddy/Caddyfile docker-compose.yaml .env; do
  [ -e "$P/$X" ] && LIST="$LIST $X"
done
echo "Sicherung: $(basename "$BACKUP")"
# shellcheck disable=SC2086
if ! tar -czf "$BACKUP.part" -C "$P" --exclude='pb_data/backups' $LIST 2>/dev/null; then
  rm -f "$BACKUP.part"
  docker start "$PB" >/dev/null 2>&1
  rm -f "$C.vor-$NEW"
  abort "Sicherung fehlgeschlagen (Speicherplatz auf dem NAS prüfen). Nichts geändert, pinn. läuft wieder."
fi
mv "$BACKUP.part" "$BACKUP"
chmod 600 "$BACKUP" 2>/dev/null
green "Sicherung fertig ($(du -h "$BACKUP" | cut -f1))."

# ── Switch version ───────────────────────────────────────────
write_version() {  # write_version <version>
  sed "s/^\(x-pocketbase-version:[^\"]*\"\)[^\"]*\(\".*\)$/\1$1\2/" "$C" > "$C.tmp" && mv "$C.tmp" "$C"
  chmod 644 "$C" 2>/dev/null
  [ "$(read_version)" = "$1" ]
}

build_start() {
  echo "Image wird gebaut (lädt PocketBase von GitHub, prüft die Prüfsumme) …"
  $DC build pocketbase || return 1
  $DC up -d pocketbase || return 1
}

go_back() {
  yellow "Zurück auf PocketBase $OLD …"
  cp -p "$C.vor-$NEW" "$C"
  if build_start && wait_ready; then
    green "PocketBase $OLD läuft wieder."
  else
    red "Auch die alte Version startet nicht. Sicherung zurückspielen:"
    echo "   $DC down"
    echo "   tar -xzf backups/$(basename "$BACKUP")"
    echo "   $DC up -d"
  fi
  echo "Kopie der Konfiguration bleibt liegen: docker-compose.yaml.vor-$NEW"
}

write_version "$NEW" || { cp -p "$C.vor-$NEW" "$C"; docker start "$PB" >/dev/null 2>&1; abort "Version konnte nicht in docker-compose.yaml eingetragen werden."; }
green "docker-compose.yaml: $OLD → $NEW"

START=$(date -u +%Y-%m-%dT%H:%M:%SZ)
if ! build_start; then
  red "Bauen/Starten mit $NEW ist fehlgeschlagen."
  go_back
  exit 1
fi

# ── Check ────────────────────────────────────────────────────
ERRORS=0
if wait_ready; then
  green "PocketBase antwortet."
else
  red "PocketBase startet nicht oder antwortet nicht."
  ERRORS=2
fi
sleep 5
check_log "$START" || [ "$ERRORS" -gt 0 ] || ERRORS=1
RUNNING=$(running_version)
[ -n "$RUNNING" ] && echo "Laufende Version: $RUNNING"
if [ -n "$RUNNING" ] && [ "$RUNNING" != "$NEW" ]; then red "Es läuft $RUNNING statt $NEW."; ERRORS=2; fi

if [ "$ERRORS" = 0 ]; then
  green "Fertig: PocketBase $NEW läuft ohne Fehler."
  echo "Bitte pinn. kurz in der App öffnen und Anmelden, Aufgaben und Einkauf ausprobieren."
  echo "Sicherung: backups/$(basename "$BACKUP") · alte Konfiguration: docker-compose.yaml.vor-$NEW"
  exit 0
fi

if [ "$ERRORS" = 2 ]; then
  if ask "Auf die alte Version $OLD zurückgehen?"; then go_back; exit 1; fi
else
  yellow "PocketBase $NEW läuft, aber im Log stehen auffällige Zeilen (siehe oben)."
  yellow "Wenn die App normal funktioniert, kann es bleiben. Sonst zurückgehen."
  if ask "Jetzt auf die alte Version $OLD zurückgehen?"; then go_back; exit 1; fi
fi
echo "Später zurück: cp docker-compose.yaml.vor-$NEW docker-compose.yaml && $DC up -d --build pocketbase"
exit 1
