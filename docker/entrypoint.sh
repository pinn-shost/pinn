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
exec pocketbase serve --http=0.0.0.0:80 --dir=/pb_data --publicDir=/pb_public --hooksDir=/pb_hooks --hooksWatch=false
