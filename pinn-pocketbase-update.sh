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
WARTEN=${PINN_PB_WARTEN:-120}

rot()  { printf '\033[31m%s\033[0m\n' "$*"; }
gruen(){ printf '\033[32m%s\033[0m\n' "$*"; }
gelb() { printf '\033[33m%s\033[0m\n' "$*"; }
abbruch() { rot "Abbruch: $*"; exit 1; }

frage() {  # frage <text> -> 0 for yes
  printf '%s [j/n] ' "$1"
  read -r A || return 1
  case "$A" in j|J|ja|Ja|JA|y|Y|yes) return 0 ;; *) return 1 ;; esac
}

# ── Preconditions ────────────────────────────────────────────
[ -f "$C" ] || abbruch "docker-compose.yaml nicht gefunden in $P – das Skript gehört in den pinn-Ordner (neben docker-compose.yaml)."
command -v docker >/dev/null 2>&1 || abbruch "Docker ist nicht installiert oder nicht im Pfad."
docker info >/dev/null 2>&1 || abbruch "Kein Zugriff auf Docker – bitte mit sudo starten: sudo sh pinn-pocketbase-update.sh"
if docker compose version >/dev/null 2>&1; then DC="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then DC="docker-compose"
else abbruch "Weder „docker compose“ noch „docker-compose“ gefunden."; fi
cd "$P" || abbruch "Ordner $P nicht erreichbar."

# Current version from the YAML anchor line: x-pocketbase-version: &pb-version "0.40.3"
version_lesen() {
  sed -n 's/^x-pocketbase-version:[^"]*"\([^"]*\)".*/\1/p' "$C" | head -n 1
}
ALT=$(version_lesen)
[ -n "$ALT" ] || abbruch "Die Zeile „x-pocketbase-version“ fehlt in docker-compose.yaml (pinn. älter als 1.100?)."

gueltig() { echo "$1" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'; }

# Version comparison: 0 if $1 < $2 (number by number)
kleiner() {
  [ "$1" = "$2" ] && return 1
  K=$(printf '%s\n%s\n' "$1" "$2" | sort -t. -k1,1n -k2,2n -k3,3n | head -n 1)
  [ "$K" = "$1" ]
}

# Health check of the running container
gesund() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsS -m 5 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1
  elif command -v wget >/dev/null 2>&1; then
    wget -q -T 5 -O /dev/null "http://127.0.0.1:$PORT/api/health" 2>/dev/null
  else
    docker exec "$PB" wget -qO- http://127.0.0.1:80/api/health >/dev/null 2>&1
  fi
}

warten() {  # waits up to $WARTEN seconds for /api/health
  N=0
  printf 'Warte auf PocketBase '
  while [ "$N" -lt "$WARTEN" ]; do
    if gesund; then echo " ok"; return 0; fi
    # container gone (crash loop) -> no point in waiting longer
    Z=$(docker inspect -f '{{.State.Status}}' "$PB" 2>/dev/null)
    if [ "$Z" = "exited" ] || [ "$Z" = "dead" ]; then echo; return 1; fi
    printf '.'; sleep 3; N=$((N + 3))
  done
  echo; return 1
}

# Shows error lines from the log since $1 (e.g. "5m" or a timestamp); returns 0 if there were none
log_pruefen() {
  L=$(docker logs --since "$1" "$PB" 2>&1)
  F=$(echo "$L" | grep -iE 'error|fehler|fehlgeschlagen|failed|panic|exception|cannot|unable|undefined|not a function|SyntaxError|TypeError|ReferenceError' \
      | grep -viE 'level=info|0 error|errors?: *0|ohne fehler' | head -n 40)
  if [ -n "$F" ]; then
    gelb "Auffällige Zeilen im Log von „$PB“:"
    echo "$F" | sed 's/^/   /'
    return 1
  fi
  gruen "Keine Fehler im Log von „$PB“."
  return 0
}

laufende_version() {
  docker exec "$PB" pocketbase --version 2>/dev/null | sed -n 's/.*version \([0-9][0-9.]*\).*/\1/p' | head -n 1
}

# ── Only check ───────────────────────────────────────────────
if [ "${1:-}" = "--check" ] || [ "${1:-}" = "pruefen" ]; then
  echo "PocketBase laut docker-compose.yaml: $ALT · läuft: $(laufende_version || echo '?')"
  OK=0
  if gesund; then gruen "PocketBase antwortet (/api/health)."; else rot "PocketBase antwortet nicht auf Port $PORT."; OK=1; fi
  log_pruefen 30m || OK=1
  exit $OK
fi

# ── Target version ───────────────────────────────────────────
echo "pinn. – PocketBase-Update"
echo "Projektordner:        $P"
echo "Aktuelle Version:     $ALT"
NEU=${1:-}
if [ -z "$NEU" ]; then
  echo "Neue Versionen: https://github.com/pocketbase/pocketbase/releases"
  printf 'Neue Version (z. B. 0.41.0): '
  read -r NEU || NEU=""
fi
NEU=$(echo "$NEU" | sed 's/^[vV]//; s/[[:space:]]//g')
gueltig "$NEU" || abbruch "„$NEU“ ist keine gültige Versionsnummer (Form 0.41.0)."
[ "$NEU" = "$ALT" ] && { gelb "Version $NEU ist schon eingetragen – nichts zu tun. (Nur prüfen: sudo sh pinn-pocketbase-update.sh --check)"; exit 0; }

if kleiner "$NEU" "$ALT"; then
  gelb "Achtung: $NEU ist ÄLTER als $ALT. Ein Rückschritt kann die Datenbank unlesbar machen."
  frage "Trotzdem fortfahren?" || abbruch "auf Wunsch abgebrochen."
fi
ALT_MINOR=$(echo "$ALT" | cut -d. -f1-2); NEU_MINOR=$(echo "$NEU" | cut -d. -f1-2)
if [ "$ALT_MINOR" != "$NEU_MINOR" ]; then
  gelb "Großer Sprung ($ALT_MINOR → $NEU_MINOR): PocketBase ändert dabei manchmal Funktionen, die die Hooks von pinn. benutzen."
  gelb "Vorher die Hinweise lesen: https://github.com/pocketbase/pocketbase/releases/tag/v$NEU"
fi

# Does the release exist? (only if the NAS has curl/wget; the build would fail later anyway)
URL="https://github.com/pocketbase/pocketbase/releases/download/v$NEU/checksums.txt"
DA=""
if command -v curl >/dev/null 2>&1; then curl -fsSL -m 20 -o /dev/null "$URL" 2>/dev/null && DA=1 || DA=0
elif command -v wget >/dev/null 2>&1; then wget -q -T 20 -O /dev/null "$URL" 2>/dev/null && DA=1 || DA=0; fi
[ "$DA" = 0 ] && abbruch "PocketBase $NEU gibt es auf GitHub nicht (oder kein Internet). Nummer prüfen."

frage "PocketBase von $ALT auf $NEU umstellen? pinn. ist dabei ein paar Minuten nicht erreichbar." || abbruch "auf Wunsch abgebrochen."

# ── Backup ───────────────────────────────────────────────────
mkdir -p "$B"
TS=$(date +%Y-%m-%d_%H%M)
SICHERUNG="$B/pinn_${TS}_vor-pocketbase.tar.gz"
[ -e "$SICHERUNG" ] && SICHERUNG="$B/pinn_${TS}_vor-pocketbase-$(date +%S).tar.gz"
cp -p "$C" "$C.vor-$NEU" || abbruch "Kopie von docker-compose.yaml konnte nicht angelegt werden."

echo "PocketBase wird für die Sicherung angehalten …"
docker stop -t 30 "$PB" >/dev/null 2>&1
LISTE=""
for X in pb_data pb_public pb_hooks konfig caddy/Caddyfile docker-compose.yaml .env; do
  [ -e "$P/$X" ] && LISTE="$LISTE $X"
done
echo "Sicherung: $(basename "$SICHERUNG")"
# shellcheck disable=SC2086
if ! tar -czf "$SICHERUNG.part" -C "$P" --exclude='pb_data/backups' $LISTE 2>/dev/null; then
  rm -f "$SICHERUNG.part"
  docker start "$PB" >/dev/null 2>&1
  rm -f "$C.vor-$NEU"
  abbruch "Sicherung fehlgeschlagen (Speicherplatz auf dem NAS prüfen). Nichts geändert, pinn. läuft wieder."
fi
mv "$SICHERUNG.part" "$SICHERUNG"
chmod 600 "$SICHERUNG" 2>/dev/null
gruen "Sicherung fertig ($(du -h "$SICHERUNG" | cut -f1))."

# ── Switch version ───────────────────────────────────────────
version_schreiben() {  # version_schreiben <version>
  sed "s/^\(x-pocketbase-version:[^\"]*\"\)[^\"]*\(\".*\)$/\1$1\2/" "$C" > "$C.tmp" && mv "$C.tmp" "$C"
  chmod 644 "$C" 2>/dev/null
  [ "$(version_lesen)" = "$1" ]
}

bauen_starten() {
  echo "Image wird gebaut (lädt PocketBase von GitHub, prüft die Prüfsumme) …"
  $DC build pocketbase || return 1
  $DC up -d pocketbase || return 1
}

zurueck() {
  gelb "Zurück auf PocketBase $ALT …"
  cp -p "$C.vor-$NEU" "$C"
  if bauen_starten && warten; then
    gruen "PocketBase $ALT läuft wieder."
  else
    rot "Auch die alte Version startet nicht. Sicherung zurückspielen:"
    echo "   $DC down"
    echo "   tar -xzf backups/$(basename "$SICHERUNG")"
    echo "   $DC up -d"
  fi
  echo "Kopie der Konfiguration bleibt liegen: docker-compose.yaml.vor-$NEU"
}

version_schreiben "$NEU" || { cp -p "$C.vor-$NEU" "$C"; docker start "$PB" >/dev/null 2>&1; abbruch "Version konnte nicht in docker-compose.yaml eingetragen werden."; }
gruen "docker-compose.yaml: $ALT → $NEU"

START=$(date -u +%Y-%m-%dT%H:%M:%SZ)
if ! bauen_starten; then
  rot "Bauen/Starten mit $NEU ist fehlgeschlagen."
  zurueck
  exit 1
fi

# ── Check ────────────────────────────────────────────────────
FEHLER=0
if warten; then
  gruen "PocketBase antwortet."
else
  rot "PocketBase startet nicht oder antwortet nicht."
  FEHLER=2
fi
sleep 5
log_pruefen "$START" || [ "$FEHLER" -gt 0 ] || FEHLER=1
LAEUFT=$(laufende_version)
[ -n "$LAEUFT" ] && echo "Laufende Version: $LAEUFT"
if [ -n "$LAEUFT" ] && [ "$LAEUFT" != "$NEU" ]; then rot "Es läuft $LAEUFT statt $NEU."; FEHLER=2; fi

if [ "$FEHLER" = 0 ]; then
  gruen "Fertig: PocketBase $NEU läuft ohne Fehler."
  echo "Bitte pinn. kurz in der App öffnen und Anmelden, Aufgaben und Einkauf ausprobieren."
  echo "Sicherung: backups/$(basename "$SICHERUNG") · alte Konfiguration: docker-compose.yaml.vor-$NEU"
  exit 0
fi

if [ "$FEHLER" = 2 ]; then
  if frage "Auf die alte Version $ALT zurückgehen?"; then zurueck; exit 1; fi
else
  gelb "PocketBase $NEU läuft, aber im Log stehen auffällige Zeilen (siehe oben)."
  gelb "Wenn die App normal funktioniert, kann es bleiben. Sonst zurückgehen."
  if frage "Jetzt auf die alte Version $ALT zurückgehen?"; then zurueck; exit 1; fi
fi
echo "Später zurück: cp docker-compose.yaml.vor-$NEU docker-compose.yaml && $DC up -d --build pocketbase"
exit 1
