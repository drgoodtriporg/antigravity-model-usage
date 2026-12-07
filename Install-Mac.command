#!/bin/sh
DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
sh "${DIR}/install.sh"
echo ""
printf "Press Enter to close..."
read -r _
