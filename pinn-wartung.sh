#!/bin/sh
# pinn. – former name of pinn-maintenance.sh (until 1.193). Kept so that the container "wartung" of older installations,
# Portainer stacks set up before 2.0 and own scripts that still start pinn-wartung.sh keep working: it hands over to
# pinn-maintenance.sh next to it, with the same arguments.
exec sh "$(dirname "$0")/pinn-maintenance.sh" "$@"
