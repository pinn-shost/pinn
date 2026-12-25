#!/bin/sh
# ─────────────────────────────────────────────────────────────
#  pinn. – Maintenance (runs in the container "wartung", see docker-compose.yaml)
#
#  Tasks:
#   • Daily backup during operation (databases backed up consistently via SQLite)
#     Rotating retention: all backups of the last BACKUP_TAGE days (default 7),
#     then one per calendar week for BACKUP_WOCHEN weeks (default 4).
#     Backups before an update or before a restore: the last 3 are kept.
#   • Jobs from the app (Settings → System → Backups & updates):
#       backup   – back up right now
#       restore  – restore a backup (pinn. is gone for about a minute)
#       update   – download the new GitHub release and apply it with pinn-setup.sh
#                  (also pre-releases with tags like v1.67.0-beta.1, since 1.66.0)
#
#  Storage (in the project folder):
#     backups/pinn_YYYY-MM-DD_HHMM[_kind].tar.gz  the backups (readable by root only)
#                                                 kind: manual, pre-update, pre-restore (none = daily backup)
#     wartung/                                    exchange with pinn.:
#        job.json       the job from the app { id, time, kind: backup|restore|update, file, scope: data|all, tag }
#        status.json    state of the last job { id, kind, state: waiting|running|done|error, step, error, message,
#                       file, version, scope, start, time }
#        backups.json   list of the backups [{ file, kind: auto|manual|pre-update|pre-restore, size, time }]
#        alive.json     sign of life every 2 minutes { time, docker, clock, days, weeks, repo }
#        maintenance.log, update.log
#
#  Until 2.0.0 (stage F2c) names, keys and values were German (auftrag.json { art: sichern|wiederherstellen|update,
#  datei, umfang: daten|alles }, lebt.json, wartung.log, backups …_manuell / _vor-update / _vor-wiederherstellung,
#  status { art, zustand: wartet|laeuft|fertig|fehler, schritt, fehler, meldung … }). This script still understands
#  all of them: a job of an older app, backups with former names (listed, rotated, restorable) and an update that an
#  older script started (update.laeuft). The app reads the status of both.
#
#  The app only writes wartung/job.json – this script checks everything else again itself
#  (file name of the backup, version number). Updates come exclusively from the repository
#  PINN_REPO (default: pinn-shost/pinn) via https://github.com.
#
#  By hand (via SSH):
#     docker exec wartung sh /projekt/pinn-maintenance.sh backup       back up now ("sichern" still works)
#     docker logs wartung                                               view the log
#  Restore without the app: docker compose down → tar -xzf backups/pinn_….tar.gz → docker compose up -d
#
#  Image operation (Portainer stack, since 1.151.0/1.152.1, PINN_BETRIEB=image): this script runs as the service
#  "wartung" with the same pinn image (/usr/local/bin/pinn-maintenance.sh). The volumes are mounted under /projekt
#  (pb_data, konfig, wartung, backups). The pinn container has no fixed name – it is found through the Compose labels
#  of the own stack (service PINN_PB_SERVICE, default "pinn"; or fixed with PINN_PB_CONTAINER). Restore covers only
#  pb_data and konfig (the app lives in the image), updates are refused (they are done in Portainer).
#  The environment variables keep their names (BACKUP_UHRZEIT, BACKUP_TAGE, BACKUP_WOCHEN, PINN_PROJEKT, PINN_BETRIEB,
#  PINN_WARTUNG_CONTAINER) – they are set in docker-compose.yaml and in existing Portainer stacks.
# ─────────────────────────────────────────────────────────────

P=${PINN_PROJEKT:-/projekt}
B="$P/backups"
W="$P/wartung"
REPO=${PINN_REPO:-pinn-shost/pinn}
BACKUP_TIME=${BACKUP_UHRZEIT:-03:30}
KEEP_DAYS=${BACKUP_TAGE:-7}
KEEP_WEEKS=${BACKUP_WOCHEN:-4}
KEEP_BEFORE=3
IMAGE=0
[ "${PINN_BETRIEB:-}" = "image" ] && IMAGE=1
if [ "$IMAGE" = 1 ]; then PB=${PINN_PB_CONTAINER:-}; else PB=${PINN_PB_CONTAINER:-pocketbase}; fi
SELF=${PINN_WARTUNG_CONTAINER:-wartung}
SCRIPT="$0"
LOG="$W/maintenance.log"

umask 077
mkdir -p "$B" "$W"
chmod 700 "$B" "$W" 2>/dev/null

# ── Odds and ends ───────────────────────────────────────────
now() { date '+%d.%m.%Y %H:%M:%S'; }
log() {
  echo "$(now) $*"
  echo "$(now) $*" >> "$LOG" 2>/dev/null
}
log_trim() {
  if [ -f "$LOG" ] && [ "$(wc -c < "$LOG")" -gt 262144 ]; then
    tail -n 600 "$LOG" > "$LOG.new" && mv "$LOG.new" "$LOG"
  fi
}
packages() {
  if command -v jq >/dev/null 2>&1 && command -v sqlite3 >/dev/null 2>&1 && command -v curl >/dev/null 2>&1 \
     && command -v docker >/dev/null 2>&1 && tar --version 2>/dev/null | grep -q GNU; then
    return 0
  fi
  # The pinn image (image operation) has no Docker client – load it as well
  EXTRA=""; [ "$IMAGE" = 1 ] && EXTRA="docker-cli"
  # shellcheck disable=SC2086
  until apk add --no-cache sqlite tar tzdata jq curl gzip $EXTRA >/dev/null 2>&1; do
    echo "$(now) Packages cannot be loaded – next attempt in 60 s"
    sleep 60
  done
}
docker_ok() { docker info >/dev/null 2>&1; }
installed_version() {
  H="$P/pb_public/index.html"
  # Image operation: the app is not in the project folder but in the image itself (same image as pinn)
  [ -f "$H" ] || H=/pb_public/index.html
  grep -m1 "const APP_VERSION" "$H" 2>/dev/null | sed -n "s/.*APP_VERSION = '\([^']*\)'.*/\1/p"
}
# Image operation: find the pinn container of the own stack (no fixed container names there)
find_pb() {
  [ "$IMAGE" = 1 ] || return 0
  if [ -n "${PINN_PB_CONTAINER:-}" ]; then PB="$PINN_PB_CONTAINER"; return 0; fi
  SERVICE=${PINN_PB_SERVICE:-pinn}
  PN=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$(hostname)" 2>/dev/null)
  ID=""
  if [ -n "$PN" ]; then
    ID=$(docker ps -aq --filter "label=com.docker.compose.project=$PN" --filter "label=com.docker.compose.service=$SERVICE" 2>/dev/null | head -n 1)
  fi
  if [ -z "$ID" ]; then
    # Fallback: exactly one container of that service on the whole host
    ALL=$(docker ps -aq --filter "label=com.docker.compose.service=$SERVICE" 2>/dev/null)
    [ "$(echo "$ALL" | grep -c .)" = "1" ] && ID="$ALL"
  fi
  [ -n "$ID" ] || return 1
  PB="$ID"
  return 0
}
md5() { md5sum "$1" 2>/dev/null | cut -d' ' -f1; }

# Former values of a job (auftrag.json of an app before 2.0.0) → English
english_value() {
  case "$1" in
    sichern) echo backup ;;
    wiederherstellen) echo restore ;;
    alles) echo all ;;
    daten) echo data ;;
    *) echo "$1" ;;
  esac
}

# Lock, so that two backups/jobs never run at the same time
lock() {
  i=0
  until mkdir "$W/.lock" 2>/dev/null; do
    i=$((i + 1))
    [ "$i" -ge 180 ] && return 1
    sleep 5
  done
  return 0
}
unlock() { rmdir "$W/.lock" 2>/dev/null; }

# With PUID/PGID pinn. does not run as root: what is written for the app must belong to the owner of the database
for_app() {
  OWNER=$(stat -c %u:%g "$P/pb_data" 2>/dev/null)
  if [ -n "$OWNER" ] && [ "$OWNER" != "0:0" ]; then chown "$OWNER" "$W" "$@" 2>/dev/null; fi
  return 0
}

# ── Status for the app ──────────────────────────────────────
JOB_ID=""; JOB_KIND=""; JOB_FILE=""; JOB_VERSION=""; JOB_SCOPE=""; JOB_START=0; JOB_TAG=""
status() {  # status <state: waiting|running|done|error> <step> [error code] [message]
  jq -n --arg id "$JOB_ID" --arg kind "$JOB_KIND" --arg state "$1" --arg step "$2" \
        --arg error "${3:-}" --arg message "${4:-}" --arg file "$JOB_FILE" --arg version "$JOB_VERSION" \
        --arg scope "$JOB_SCOPE" --argjson start "${JOB_START:-0}" --argjson time "$(date +%s)" \
        '{id:$id, kind:$kind, state:$state, step:$step, error:$error, message:$message, file:$file,
          version:$version, scope:$scope, start:$start, time:$time}' \
        > "$W/status.json.new" 2>/dev/null && for_app "$W/status.json.new" && mv "$W/status.json.new" "$W/status.json"
}
alive() {
  D=false; docker_ok && D=true
  jq -n --argjson time "$(date +%s)" --argjson docker "$D" --arg clock "$BACKUP_TIME" \
        --argjson days "$KEEP_DAYS" --argjson weeks "$KEEP_WEEKS" --arg repo "$REPO" \
        '{time:$time, docker:$docker, clock:$clock, days:$days, weeks:$weeks, repo:$repo}' \
        > "$W/alive.json.new" 2>/dev/null && for_app "$W/alive.json.new" && mv "$W/alive.json.new" "$W/alive.json"
}

# Kind of a backup from its file name (also the former names before 2.0.0)
backup_kind() {
  case "$1" in
    *_pre-update.tar.gz|*_vor-update.tar.gz) echo pre-update ;;
    *_pre-restore.tar.gz|*_vor-wiederherstellung.tar.gz) echo pre-restore ;;
    *_manual.tar.gz|*_manuell.tar.gz) echo manual ;;
    *) echo auto ;;
  esac
}
# List of the backups for the app (newest first)
backup_list() {
  (
    for F in "$B"/pinn_*.tar.gz; do
      [ -f "$F" ] || continue
      N=$(basename "$F")
      jq -n --arg f "$N" --arg k "$(backup_kind "$N")" --argjson s "$(stat -c %s "$F")" --argjson t "$(stat -c %Y "$F")" \
            '{file:$f, kind:$k, size:$s, time:$t}'
    done
  ) | jq -s 'sort_by(-.time)' > "$W/backups.json.new" 2>/dev/null && for_app "$W/backups.json.new" && mv "$W/backups.json.new" "$W/backups.json"
}

# ── Backup ──────────────────────────────────────────────────
LAST_BACKUP=""
back_up() {  # back_up [manual|pre-update|pre-restore]
  KIND="$1"
  TS=$(date +%Y-%m-%d_%H%M)
  if [ -n "$KIND" ]; then NAME="pinn_${TS}_$KIND"; else NAME="pinn_$TS"; fi
  if [ -e "$B/$NAME.tar.gz" ]; then
    # same minute: wait briefly so that nothing is overwritten
    S=$(date +%S | sed 's/^0//'); sleep $((61 - ${S:-0}))
    TS=$(date +%Y-%m-%d_%H%M)
    if [ -n "$KIND" ]; then NAME="pinn_${TS}_$KIND"; else NAME="pinn_$TS"; fi
  fi
  TARGET="$B/$NAME.tar"
  TMP="$W/.backup-tmp"
  log "Backup starts ($NAME)"
  rm -rf "$TMP" "$W/.sicherung" "$B"/*.part "$B"/*.part.gz
  mkdir -p "$TMP/pb_data"
  for DB in "$P"/pb_data/*.db; do
    [ -f "$DB" ] || continue
    if ! nice -n 19 sqlite3 "$DB" ".timeout 30000" ".backup '$TMP/pb_data/$(basename "$DB")'"; then
      log "ERROR: $DB could not be backed up"
      rm -rf "$TMP"
      return 1
    fi
  done
  installed_version > "$TMP/pinn-version.txt"
  PARTS=""
  for X in pb_data pb_public pb_hooks caddy traccar/data konfig tailscale docker-compose.yaml .env; do
    [ -e "$P/$X" ] && PARTS="$PARTS $X"
  done
  # shellcheck disable=SC2086
  if nice -n 19 tar -cf "$TARGET.part" -C "$P" \
       --exclude='pb_data/*.db' --exclude='pb_data/*.db-wal' --exclude='pb_data/*.db-shm' \
       --exclude='pb_data/*.db-journal' --exclude='pb_data/backups' $PARTS \
     && nice -n 19 tar -rf "$TARGET.part" -C "$TMP" pb_data pinn-version.txt \
     && nice -n 19 gzip -6 "$TARGET.part" \
     && mv "$TARGET.part.gz" "$TARGET.gz"; then
    rm -rf "$TMP"
    chmod 600 "$TARGET.gz" 2>/dev/null
    LAST_BACKUP="$NAME.tar.gz"
    log "Backup done: $NAME.tar.gz ($(du -h "$TARGET.gz" | cut -f1))"
    return 0
  fi
  log "ERROR: backup failed (check the free space on the NAS)"
  rm -rf "$TMP" "$TARGET.part" "$TARGET.part.gz"
  return 1
}

# Retention: all backups of the last $KEEP_DAYS days, then the newest per week for $KEEP_WEEKS weeks
rotate() {
  DAY_LIST=" "; ND=0; WEEK_LIST=" "; NW=0
  for F in $(ls -1 "$B"/pinn_*.tar.gz 2>/dev/null | sort -r); do
    N=$(basename "$F")
    # daily and manual backups (former name _manuell as well); backups before update/restore: see below
    RD=$(echo "$N" | sed -n -E 's/^pinn_([0-9]{4}-[0-9]{2}-[0-9]{2})_[0-9]{4}(_manual|_manuell)?\.tar\.gz$/\1/p')
    [ -n "$RD" ] || continue
    case "$DAY_LIST" in *" $RD "*) continue ;; esac
    if [ "$ND" -lt "$KEEP_DAYS" ]; then DAY_LIST="$DAY_LIST$RD "; ND=$((ND + 1)); continue; fi
    WK=$(date -d "$RD" +%G-%V 2>/dev/null)
    [ -n "$WK" ] || WK="$RD"
    case "$WEEK_LIST" in
      *" $WK "*) rm -f "$F"; log "Removed: $N"; continue ;;
    esac
    if [ "$NW" -lt "$KEEP_WEEKS" ]; then WEEK_LIST="$WEEK_LIST$WK "; NW=$((NW + 1)); continue; fi
    rm -f "$F"; log "Removed: $N"
  done
  # Backups before update or restore (also the former names …_vor-…): the newest $KEEP_BEFORE are kept
  ls -1t "$B"/pinn_*_pre-*.tar.gz "$B"/pinn_*_vor-*.tar.gz 2>/dev/null | tail -n +$((KEEP_BEFORE + 1)) | while read -r F; do
    rm -f "$F"; log "Removed: $(basename "$F")"
  done
}

# Daily backup due?
due() {
  TODAY=$(date +%Y-%m-%d)
  [ "$(cat "$W/.last-daily-backup" 2>/dev/null)" = "$TODAY" ] && return 1
  if [ -f "$W/.failed-attempt" ]; then
    FA=$(cat "$W/.failed-attempt" 2>/dev/null); [ -n "$FA" ] || FA=0
    [ $(($(date +%s) - FA)) -lt 1800 ] && return 1   # after an error only again in 30 minutes
  fi
  if ls "$B"/pinn_"${TODAY}"_[0-9][0-9][0-9][0-9].tar.gz >/dev/null 2>&1; then
    echo "$TODAY" > "$W/.last-daily-backup"; return 1
  fi
  H=$(date +%H%M); Z=$(echo "$BACKUP_TIME" | tr -d ':')
  [ "$H" -ge "$Z" ] 2>/dev/null && return 0
  # before the set time only if there is no backup at all yet
  ls "$B"/pinn_*.tar.gz >/dev/null 2>&1 && return 1
  return 0
}
daily_backup() {
  if back_up ""; then
    date +%Y-%m-%d > "$W/.last-daily-backup"
    rm -f "$W/.failed-attempt"
    rotate
  else
    date +%s > "$W/.failed-attempt"
  fi
  backup_list
}

# ── Stop/start PocketBase ───────────────────────────────────
wait_pb() {
  i=0
  while [ "$i" -lt 90 ]; do
    docker exec "$PB" wget -qO- http://127.0.0.1:80/api/health >/dev/null 2>&1 && return 0
    sleep 2; i=$((i + 1))
  done
  return 1
}

# Replace the contents of a folder (the folder itself stays – other containers have it mounted)
move_contents() {  # move_contents <source> <target>
  mkdir -p "$2"
  find "$1" -mindepth 1 -maxdepth 1 -exec mv {} "$2"/ \; 2>/dev/null
}

# ── Job: backup ─────────────────────────────────────────────
job_backup() {
  status running backup
  if back_up manual; then
    JOB_FILE="$LAST_BACKUP"
    rotate; backup_list
    status done done
  else
    backup_list
    status error backup backup
  fi
}

# ── Job: restore ────────────────────────────────────────────
job_restore() {
  # Own name: rotate() (called below) uses other variables for its own purposes
  QFILE="$JOB_FILE"
  if ! echo "$QFILE" | grep -qE '^pinn_[A-Za-z0-9_.-]+\.tar\.gz$' || [ ! -f "$B/$QFILE" ]; then
    status error start file; return
  fi
  case "$JOB_SCOPE" in
    all) if [ "$IMAGE" = 1 ]; then PARTS="pb_data konfig"; else PARTS="pb_data pb_public pb_hooks konfig"; fi ;;
    *) JOB_SCOPE=data; PARTS="pb_data" ;;
  esac
  if ! docker_ok || ! find_pb; then status error start docker; return; fi
  log "Restore of $QFILE ($JOB_SCOPE)"

  # 1. Back up the current state
  status running backup
  if ! back_up pre-restore; then backup_list; status error backup backup; return; fi
  rotate; backup_list

  # 2. Unpack and check
  status running unpack
  RT="$W/.restore-tmp"; BEFORE="$W/.before"
  rm -rf "$RT" "$BEFORE"; mkdir -p "$RT" "$BEFORE"
  PRESENT=$(tar -tzf "$B/$QFILE" 2>/dev/null | cut -d/ -f1 | sort -u)
  CHOSEN=""
  for T in $PARTS; do
    echo "$PRESENT" | grep -qx "$T" && CHOSEN="$CHOSEN $T"
  done
  # shellcheck disable=SC2086
  if [ -z "$CHOSEN" ] || ! tar -xzf "$B/$QFILE" -C "$RT" $CHOSEN; then
    rm -rf "$RT" "$BEFORE"; status error unpack unpack; return
  fi
  if [ ! -s "$RT/pb_data/data.db" ] || [ "$(sqlite3 "$RT/pb_data/data.db" 'PRAGMA quick_check;' 2>/dev/null)" != "ok" ]; then
    rm -rf "$RT" "$BEFORE"; status error unpack corrupt; return
  fi

  # 3. Stop pinn., replace, start
  status running stop
  docker stop -t 30 "$PB" >/dev/null 2>&1
  status running apply
  for T in $CHOSEN; do
    move_contents "$P/$T" "$BEFORE/$T"
    move_contents "$RT/$T" "$P/$T"
  done
  status running launch
  docker start "$PB" >/dev/null 2>&1
  if wait_pb; then
    rm -rf "$RT" "$BEFORE"
    log "Restore done ($QFILE)"
    status done done
    return
  fi

  # 4. Does not start: restore the old state
  log "ERROR: pinn. does not start with the backup – the old state is brought back"
  docker stop -t 30 "$PB" >/dev/null 2>&1
  for T in $CHOSEN; do
    rm -rf "${P:?}/$T.broken"; mkdir -p "$P/$T.broken"
    move_contents "$P/$T" "$P/$T.broken"
    move_contents "$BEFORE/$T" "$P/$T"
    rm -rf "${P:?}/$T.broken"
  done
  docker start "$PB" >/dev/null 2>&1
  wait_pb
  rm -rf "$RT" "$BEFORE"
  status error launch start
}

# ── Job: update ─────────────────────────────────────────────
job_update() {
  TAG="$JOB_TAG"
  if ! echo "$TAG" | grep -qE '^v?[0-9]+(\.[0-9]+){1,3}(-[0-9A-Za-z][0-9A-Za-z.]*)?$'; then status error start tag; return; fi
  JOB_VERSION=$(echo "$TAG" | sed 's/^v//')
  # Image operation: updates are done in Portainer ("Update the stack" with "Re-pull image")
  if [ "$IMAGE" = 1 ]; then status error start image; return; fi
  if ! docker_ok; then status error start docker; return; fi
  log "Update to $JOB_VERSION ($REPO $TAG)"

  # 1. Backup beforehand
  status running backup
  if ! back_up pre-update; then backup_list; status error backup backup; return; fi
  rotate; backup_list

  # 2. Download and unpack the release
  status running download
  U="$W/.update"; rm -rf "$U"; mkdir -p "$U"
  if ! curl -fsSL --retry 2 --connect-timeout 20 --max-time 900 -o "$U/pinn.tar.gz" \
        "https://github.com/$REPO/archive/refs/tags/$TAG.tar.gz"; then
    rm -rf "$U"; status error download download; return
  fi
  status running unpack
  if ! tar -xzf "$U/pinn.tar.gz" -C "$U"; then rm -rf "$U"; status error unpack unpack; return; fi
  Q=$(find "$U" -mindepth 1 -maxdepth 1 -type d | head -1)
  # Since 1.39.0 the app lies in the release at pb_public/index.html (layout as on the NAS);
  # older releases still have it at the very top.
  if [ -z "$Q" ] || [ ! -f "$Q/pinn-setup.sh" ] || [ ! -f "$Q/docker-compose.yaml" ] \
     || { [ ! -f "$Q/pb_public/index.html" ] && [ ! -f "$Q/index.html" ]; }; then
    rm -rf "$U"; status error unpack package; return
  fi
  FOLDER="pinn-$JOB_VERSION"
  rm -rf "${P:?}/$FOLDER"
  mv "$Q" "$P/$FOLDER"
  rm -rf "$U"

  # 3. Start pinn-setup.sh in a helper container of its own – it keeps running even if this
  #    container is recreated in the process (docker compose up), and reports its result in wartung/.
  status running install
  HOST=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/projekt"}}{{.Source}}{{end}}{{end}}' "$SELF" 2>/dev/null)
  PN=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$SELF" 2>/dev/null)
  IMG=$(docker inspect -f '{{.Config.Image}}' "$SELF" 2>/dev/null)
  if [ -z "$HOST" ] || [ -z "$IMG" ]; then status error install docker; return; fi
  rm -f "$W/update.exit"; : > "$W/update.log"; for_app "$W/update.log"
  jq -n --arg id "$JOB_ID" --arg version "$JOB_VERSION" --argjson start "$JOB_START" \
        '{id:$id, version:$version, start:$start}' > "$W/update.running"
  docker rm -f pinn-update >/dev/null 2>&1
  if ! docker run -d --rm --name pinn-update \
        -v /var/run/docker.sock:/var/run/docker.sock -v "$HOST:$HOST" -w "$HOST" \
        -e COMPOSE_PROJECT_NAME="$PN" -e TZ="${TZ:-Europe/Berlin}" \
        --entrypoint sh "$IMG" -c "sh '$FOLDER/pinn-setup.sh' --lang de > wartung/update.log 2>&1; echo \$? > wartung/update.exit" \
        >/dev/null 2>&1; then
    rm -f "$W/update.running"; status error install docker; return
  fi
  update_finish
}

# Waits for pinn-setup.sh to finish (also after a restart of this container). An update started by the maintenance
# script of a version before 2.0.0 left update.laeuft – it is taken over.
update_finish() {
  [ -f "$W/update.laeuft" ] && [ ! -f "$W/update.running" ] && mv "$W/update.laeuft" "$W/update.running"
  rm -f "$W/update.laeuft"
  [ -f "$W/update.running" ] || return 0
  JOB_KIND=update
  JOB_ID=$(jq -r '.id // ""' "$W/update.running" 2>/dev/null)
  JOB_VERSION=$(jq -r '.version // ""' "$W/update.running" 2>/dev/null)
  JOB_START=$(jq -r '.start // 0' "$W/update.running" 2>/dev/null)
  JOB_FILE=""; JOB_SCOPE=""
  status running install
  i=0
  while [ ! -f "$W/update.exit" ]; do
    i=$((i + 1))
    if [ "$i" -gt 800 ] || { [ $((i % 10)) -eq 0 ] && ! docker inspect pinn-update >/dev/null 2>&1 && [ ! -f "$W/update.exit" ]; }; then
      sleep 2
      [ -f "$W/update.exit" ] && break
      log "ERROR: update helper container ended without a result"
      rm -f "$W/update.running"
      status error install aborted
      return 1
    fi
    sleep 3
  done
  C=$(cat "$W/update.exit" 2>/dev/null)
  rm -f "$W/update.running" "$W/update.exit"
  rm -rf "${P:?}/pinn-$JOB_VERSION"
  if [ "$C" = "0" ]; then
    status running restart
    # Load new hooks (PocketBase only reads pb_hooks on start)
    docker restart -t 30 "$PB" >/dev/null 2>&1
    wait_pb
    log "Update done: pinn. $JOB_VERSION"
    status done done
  else
    log "ERROR: pinn-setup.sh ended with code $C (log: wartung/update.log)"
    status error install setup "$(tail -n 3 "$W/update.log" 2>/dev/null | sed 's/\x1b\[[0-9;]*m//g' | tr '\n' ' ' | cut -c1-300)"
  fi
  backup_list
  # Was this script itself renewed? Then restart (Docker brings the container straight back).
  if [ -n "$SCRIPT_MD5" ] && [ "$(md5 "$SCRIPT")" != "$SCRIPT_MD5" ]; then
    log "Maintenance script was renewed – restart"
    unlock
    exit 0
  fi
  return 0
}

# ── Jobs from the app ───────────────────────────────────────
# job.json (English keys); auftrag.json from an app before 2.0.0 (German keys and values) is understood as well
take_job() {
  if mv "$W/job.json" "$W/job.taken" 2>/dev/null; then
    A="$W/job.taken"
    JOB_KIND=$(jq -r '.kind // ""' "$A" 2>/dev/null)
    JOB_FILE=$(jq -r '.file // ""' "$A" 2>/dev/null)
    JOB_SCOPE=$(jq -r '.scope // ""' "$A" 2>/dev/null)
  elif mv "$W/auftrag.json" "$W/job.taken" 2>/dev/null; then
    A="$W/job.taken"
    JOB_KIND=$(english_value "$(jq -r '.art // ""' "$A" 2>/dev/null)")
    JOB_FILE=$(jq -r '.datei // ""' "$A" 2>/dev/null)
    JOB_SCOPE=$(english_value "$(jq -r '.umfang // ""' "$A" 2>/dev/null)")
  else
    return 0
  fi
  JOB_ID=$(jq -r '.id // ""' "$A" 2>/dev/null)
  JOB_TAG=$(jq -r '.tag // ""' "$A" 2>/dev/null)
  JOB_VERSION=""; JOB_START=$(date +%s)
  rm -f "$A"
  status waiting wait
  if ! lock; then status error wait busy; return; fi
  case "$JOB_KIND" in
    backup) job_backup ;;
    restore) job_restore ;;
    update) job_update ;;
    *) status error start unknown ;;
  esac
  unlock
}

# Hidden working files of a script before 2.0.0 → the new names (only what may still be needed)
take_over_former() {
  [ -f "$W/wartung.log" ] && { cat "$W/wartung.log" >> "$LOG" 2>/dev/null; rm -f "$W/wartung.log"; }
  [ -f "$W/.letzte-tagessicherung" ] && { [ -f "$W/.last-daily-backup" ] || mv "$W/.letzte-tagessicherung" "$W/.last-daily-backup"; rm -f "$W/.letzte-tagessicherung"; }
  [ -f "$W/.fehlversuch" ] && { [ -f "$W/.failed-attempt" ] || mv "$W/.fehlversuch" "$W/.failed-attempt"; rm -f "$W/.fehlversuch"; }
  if [ -d "$W/.vorher" ] && [ ! -d "$W/.before" ]; then mv "$W/.vorher" "$W/.before"; fi
  rm -rf "$W/.vorher" "$W/.sperre" "$W/.sicherung" "$W/.wiederherstellung" "$W/auftrag.laeuft"
  rm -f "$W/lebt.json" "$W"/*.neu
}

# ── Service ─────────────────────────────────────────────────
service() {
  packages
  SCRIPT_MD5=$(md5 "$SCRIPT")
  take_over_former
  rm -rf "$W/.lock" "$W/.backup-tmp" "$W/.update"
  rm -f "$B"/*.part "$B"/*.part.gz "$W"/*.new
  chmod 600 "$B"/pinn_*.tar.gz 2>/dev/null
  if [ "$IMAGE" = 1 ] && docker_ok && ! find_pb; then
    log "Note: pinn container of the stack not found (service ${PINN_PB_SERVICE:-pinn}) – restore only once it runs"
  fi
  # Interrupted restore (container ended during the replacement): restore the old state
  if [ -d "$W/.before" ] && [ -n "$(ls -A "$W/.before" 2>/dev/null)" ]; then
    log "Interrupted restore found – the old state is brought back"
    docker stop -t 30 "$PB" >/dev/null 2>&1
    for T in pb_data pb_public pb_hooks konfig; do
      [ -n "$(ls -A "$W/.before/$T" 2>/dev/null)" ] || continue
      rm -rf "${P:?}/$T.broken"; mkdir -p "$P/$T.broken"
      move_contents "$P/$T" "$P/$T.broken"
      move_contents "$W/.before/$T" "$P/$T"
      rm -rf "${P:?}/$T.broken"
    done
    docker start "$PB" >/dev/null 2>&1
    JOB_KIND=restore; status error launch aborted
  fi
  rm -rf "$W/.before" "$W/.restore-tmp"
  # A job that was still "running" (also the former value "laeuft") without an update in progress was interrupted
  if [ -f "$W/status.json" ] && [ ! -f "$W/update.running" ] && [ ! -f "$W/update.laeuft" ]; then
    ST=$(jq -r '.state // .zustand // ""' "$W/status.json" 2>/dev/null)
    if [ "$ST" = "running" ] || [ "$ST" = "laeuft" ]; then
      JOB_KIND=$(english_value "$(jq -r '.kind // .art // ""' "$W/status.json")"); JOB_ID=$(jq -r '.id // ""' "$W/status.json")
      status error start aborted
    fi
  fi
  [ "$IMAGE" = 1 ] && log "Running as an image (Portainer stack): backups and restore here, updates in Portainer"
  log "Maintenance started – daily backup at $BACKUP_TIME, kept: $KEEP_DAYS days + $KEEP_WEEKS weeks"
  docker_ok || log "Note: no access to Docker (/var/run/docker.sock) – restore and updates from the app are off"
  alive
  backup_list
  if [ -f "$W/update.running" ] || [ -f "$W/update.laeuft" ]; then
    lock && { update_finish; unlock; }
  fi
  trap 'unlock; exit 0' TERM INT
  ALIVE_AT=$(date +%s)
  while true; do
    if [ -f "$W/job.json" ] || [ -f "$W/auftrag.json" ]; then take_job; alive; fi
    if due; then
      if lock; then daily_backup; unlock; fi
      log_trim
    fi
    N=$(date +%s)
    if [ $((N - ALIVE_AT)) -ge 120 ]; then alive; ALIVE_AT=$N; fi
    sleep 5 &
    wait $!
  done
}

case "$1" in
  backup|sichern)
    packages
    if ! lock; then echo "Another backup is running right now – please try again later."; exit 1; fi
    # second argument: kind of the backup (former names are understood)
    case "${2:-manual}" in
      manuell) K=manual ;; vor-update) K=pre-update ;; vor-wiederherstellung) K=pre-restore ;; *) K="${2:-manual}" ;;
    esac
    if back_up "$K"; then rotate; backup_list; unlock; exit 0; fi
    backup_list; unlock; exit 1
    ;;
  list|liste) packages; backup_list; cat "$W/backups.json" ;;
  *) service ;;
esac
