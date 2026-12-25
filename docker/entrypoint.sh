#!/bin/sh
# pinn. – start script of the image (docker/Dockerfile, since 1.151.0)
# Reads the values saved by the set-up wizard (they take precedence over the environment variables of the stack),
# then starts PocketBase. After saving in the wizard pinn. restarts itself; Docker brings it straight back.
K=/pinn_konfig/pinn.env
if [ -f "$K" ]; then
  if ( . "$K" ) >/dev/null 2>&1; then
    set -a; . "$K"; set +a
  else
    echo "Set-up: $K is faulty and is ignored"
  fi
fi
# Add-ons (since 1.171.0): the files of installed add-ons live in the image only until the container is replaced. pinn. keeps a copy
# of them on the data volume (/pb_data/pinn_addons/files/<add-on>/pb_hooks|pb_public/…; until 2.0.2 /pb_data/pinn_erweiterungen/dateien,
# taken over by pinn. at its next start) - put them back before the start.
for A in /pb_data/pinn_erweiterungen/dateien /pb_data/pinn_addons/files; do
  [ -d "$A" ] || continue
  for d in "$A"/*/; do
    [ -d "$d" ] || continue
    case "$(basename "$d")" in _alt|_old|_vorher|_previous) continue ;; esac
    [ -d "${d}pb_hooks" ] && cp -R "${d}pb_hooks/." /pb_hooks/ 2>/dev/null
    [ -d "${d}pb_public" ] && cp -R "${d}pb_public/." /pb_public/ 2>/dev/null
  done
done
# PUID/PGID (since 2.1.0): run as this user instead of root. Port 80 stays – Docker lets every user open it inside a container
# (net.ipv4.ip_unprivileged_port_start = 0, Docker 20.10 or newer); where that is not the case, pinn. stays root.
# Files that still belong to root (first start with PUID, restored backup, update) are handed over before the start.
AS=""
PUID="${PUID:-0}"; PGID="${PGID:-$PUID}"
case "$PUID$PGID" in *[!0-9]*) echo "PUID/PGID must be numbers – pinn. runs as root"; PUID=0 ;; esac
if [ "$(id -u)" != 0 ]; then
  echo "pinn. was started with \"user:\" – better set PUID and PGID, otherwise add-ons cannot be installed"
elif [ "$PUID" != 0 ]; then
  if [ "$(cat /proc/sys/net/ipv4/ip_unprivileged_port_start 2>/dev/null || echo 1024)" -gt 80 ] || ! command -v su-exec >/dev/null 2>&1; then
    echo "PUID/PGID: not possible with this Docker version – pinn. runs as root"
  else
    for D in /pb_data /pinn_konfig /pinn_wartung /pb_hooks /pb_public; do
      [ -d "$D" ] && find "$D" \( ! -user "$PUID" -o ! -group "$PGID" \) -exec chown -h "$PUID:$PGID" {} +
    done
    AS="su-exec $PUID:$PGID"
    echo "pinn. runs as $PUID:$PGID"
  fi
fi
# shellcheck disable=SC2086
exec $AS pocketbase serve --http=0.0.0.0:80 --dir=/pb_data --publicDir=/pb_public --hooksDir=/pb_hooks --hooksWatch=false
