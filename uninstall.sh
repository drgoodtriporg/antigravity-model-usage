#!/bin/sh
# ORBIT // Clean Uninstaller (macOS / Linux)

set -e

TARGET_DIR="${ANTIGRAVITY_PLUGINS_DIR:-$HOME/.gemini/config/plugins}/orbit-usage"
TARGET_HUD_APP="${HUD_APPS_DIR:-$HOME/Applications}/Orbit Usage HUD.app"
LAUNCH_AGENT="$HOME/Library/LaunchAgents/dev.orbit.usage-hud.plist"
CLI_LINK="${ORBIT_BIN_DIR:-$HOME/.local/bin}/orbit-usage"

echo "Uninstalling ORBIT Model Usage..."

pkill -x OrbitUsageHUD >/dev/null 2>&1 || true
pkill -f "orbit-usage/dist/server.cjs" >/dev/null 2>&1 || true

rm -rf "${TARGET_DIR}"
rm -rf "${TARGET_HUD_APP}"
rm -f "${LAUNCH_AGENT}"
rm -f "${CLI_LINK}"
rm -f "$HOME/.gemini/config/orbit-usage-agy-cache.json"
rm -f "$HOME/.gemini/config/orbit-usage-grok-cache.json"
rm -f "$HOME/.gemini/config/orbit-usage-scan-cache.json"

echo "Removed ORBIT plugin, HUD app, and temporary caches."
echo "(User preferences at ~/.gemini/config/orbit-model-usage-settings.json preserved; delete manually if desired.)"
