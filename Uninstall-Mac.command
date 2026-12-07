#!/bin/sh
DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
sh "${DIR}/uninstall.sh"
echo ""
printf "Press Enter to close..."
read -r _
