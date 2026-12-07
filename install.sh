#!/bin/sh
# ORBIT // AI Agent Model Usage & Cost Telemetry — One-Step Installer (macOS / Linux)

set -e

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
SOURCE_PLUGIN="${SCRIPT_DIR}/plugin"
SOURCE_HUD_APP="${SCRIPT_DIR}/macos/Orbit Usage HUD.app"
TARGET_ROOT="${ANTIGRAVITY_PLUGINS_DIR:-$HOME/.gemini/config/plugins}"
TARGET_DIR="${TARGET_ROOT}/orbit-usage"
APPS_DIR="${HUD_APPS_DIR:-$HOME/Applications}"
TARGET_HUD_APP="${APPS_DIR}/Orbit Usage HUD.app"
LOCAL_BIN_DIR="${ORBIT_BIN_DIR:-$HOME/.local/bin}"

NO_LAUNCH=0
SKIP_LIVE=0
for arg in "$@"; do
  if [ "${arg}" = "--no-launch" ]; then NO_LAUNCH=1; fi
  if [ "${arg}" = "--skip-live" ]; then SKIP_LIVE=1; fi
done

echo "============================================================"
echo "  ORBIT // AI Agent Model Usage Installer (v1.0.0)"
echo "============================================================"
echo ""

if [ ! -f "${SOURCE_PLUGIN}/plugin.json" ] || [ ! -f "${SOURCE_PLUGIN}/dist/server.cjs" ] || [ ! -f "${SOURCE_PLUGIN}/dist/app.html" ]; then
  echo "Error: Missing bundled plugin files in ${SOURCE_PLUGIN}/dist."
  echo "Run 'node build.mjs' first or extract the complete release archive."
  exit 1
fi

find_node() {
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  for candidate in \
    "/opt/homebrew/bin/node" \
    "/usr/local/bin/node" \
    "${HOME}/.volta/bin/node" \
    "${HOME}/.fnm/current/bin/node" \
    "${HOME}/.nodenv/shims/node" \
    "${HOME}/.asdf/shims/node" \
    "${HOME}/.local/share/mise/shims/node" \
    "/usr/bin/node"
  do
    if [ -x "${candidate}" ]; then
      printf '%s\n' "${candidate}"
      return 0
    fi
  done
  return 1
}

find_agy() {
  for cand in \
    "${AGY_BIN:-}" \
    "${HOME}/.local/bin/agy" \
    "/opt/homebrew/bin/agy" \
    "/usr/local/bin/agy" \
    "${HOME}/.gemini/antigravity/bin/agy" \
    "/usr/bin/agy"
  do
    if [ -n "${cand}" ] && [ -x "${cand}" ]; then
      printf '%s\n' "${cand}"
      return 0
    fi
  done
  if command -v agy >/dev/null 2>&1; then
    command -v agy
    return 0
  fi
  return 1
}

echo "1) Checking Node.js runtime..."
NODE_BIN="$(find_node || true)"
if [ -z "${NODE_BIN}" ]; then
  echo "Error: Node.js 18+ not found. Install LTS from https://nodejs.org/ and re-run."
  exit 1
fi
echo "   Detected Node.js $("${NODE_BIN}" -v) (${NODE_BIN})"

echo ""
echo "2) Installing Antigravity 2.0 plugin to ${TARGET_DIR}..."
mkdir -p "${TARGET_DIR}/assets" "${TARGET_DIR}/bin" "${TARGET_DIR}/dist" "${TARGET_DIR}/skills/orbit-usage-setup"
cp "${SOURCE_PLUGIN}/plugin.json" "${TARGET_DIR}/plugin.json"
cp "${SOURCE_PLUGIN}/README.md" "${TARGET_DIR}/README.md"
cp "${SOURCE_PLUGIN}/assets/logo.svg" "${TARGET_DIR}/assets/logo.svg"
cp "${SOURCE_PLUGIN}/bin/start.sh" "${TARGET_DIR}/bin/start.sh"
cp "${SOURCE_PLUGIN}/dist/server.cjs" "${TARGET_DIR}/dist/server.cjs"
cp "${SOURCE_PLUGIN}/dist/app.html" "${TARGET_DIR}/dist/app.html"
if [ -f "${SOURCE_PLUGIN}/dist/cli.cjs" ]; then
  cp "${SOURCE_PLUGIN}/dist/cli.cjs" "${TARGET_DIR}/dist/cli.cjs"
  chmod 755 "${TARGET_DIR}/dist/cli.cjs"
fi
if [ -f "${SOURCE_PLUGIN}/dist/hud.html" ]; then
  cp "${SOURCE_PLUGIN}/dist/hud.html" "${TARGET_DIR}/dist/hud.html"
fi
if [ -f "${SOURCE_PLUGIN}/bin/verify.mjs" ]; then
  cp "${SOURCE_PLUGIN}/bin/verify.mjs" "${TARGET_DIR}/bin/verify.mjs"
elif [ -f "${SCRIPT_DIR}/verify.mjs" ]; then
  cp "${SCRIPT_DIR}/verify.mjs" "${TARGET_DIR}/bin/verify.mjs"
fi
if [ -f "${SOURCE_PLUGIN}/skills/orbit-usage-setup/SKILL.md" ]; then
  cp "${SOURCE_PLUGIN}/skills/orbit-usage-setup/SKILL.md" "${TARGET_DIR}/skills/orbit-usage-setup/SKILL.md"
fi
chmod 755 "${TARGET_DIR}/bin/start.sh"
if [ -f "${TARGET_DIR}/bin/verify.mjs" ]; then
  chmod 755 "${TARGET_DIR}/bin/verify.mjs"
fi

# Bind verified absolute Node.js binary into mcp_config.json
printf '%s\n' "${NODE_BIN}" > "${TARGET_DIR}/bin/node_path.txt"
cat > "${TARGET_DIR}/mcp_config.json" <<EOF
{
  "mcpServers": {
    "orbit-usage": {
      "command": "${NODE_BIN}",
      "args": ["\${PLUGIN_ROOT}/dist/server.cjs"]
    }
  }
}
EOF

# Install `orbit-usage` CLI convenience wrapper into ~/.local/bin if writable
if [ -f "${TARGET_DIR}/dist/cli.cjs" ]; then
  mkdir -p "${LOCAL_BIN_DIR}" 2>/dev/null || true
  if [ -w "${LOCAL_BIN_DIR}" ]; then
    cat > "${LOCAL_BIN_DIR}/orbit-usage" <<EOF
#!/bin/sh
exec "${NODE_BIN}" "${TARGET_DIR}/dist/cli.cjs" "\$@"
EOF
    chmod 755 "${LOCAL_BIN_DIR}/orbit-usage"
    echo "   Installed CLI command: ${LOCAL_BIN_DIR}/orbit-usage"
  fi
fi

if [ "$(uname -s)" = "Darwin" ]; then
  xattr -dr com.apple.quarantine "${TARGET_DIR}" >/dev/null 2>&1 || true
fi

echo ""
echo "3) Running MCP server self-check..."
TEST_OUT="$(printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"installer","version":"1.0"}}}' | "${NODE_BIN}" "${TARGET_DIR}/dist/server.cjs" 2>&1 || true)"
if printf '%s' "${TEST_OUT}" | grep -q '"serverInfo"'; then
  echo "   MCP stdio handshake passed."
else
  echo "   Self-check failed: ${TEST_OUT}"
  exit 1
fi

AGY_BIN="$(find_agy || true)"
if [ -n "${AGY_BIN}" ] && [ -z "${ANTIGRAVITY_PLUGINS_DIR:-}" ]; then
  echo ""
  echo "4) Enabling plugin via official agy CLI..."
  "${AGY_BIN}" plugin enable orbit-usage >/dev/null 2>&1 || true
fi

# macOS: Build (if needed) & install native Orbit Usage HUD.app
if [ "$(uname -s)" = "Darwin" ]; then
  if [ ! -d "${SOURCE_HUD_APP}" ] && [ -f "${SCRIPT_DIR}/macos-src/build-macos-app.sh" ] && command -v swiftc >/dev/null 2>&1; then
    echo ""
    echo "5) Compiling native macOS Orbit Usage HUD.app..."
    sh "${SCRIPT_DIR}/macos-src/build-macos-app.sh" "${SCRIPT_DIR}/macos" || true
  fi
  if [ -d "${SOURCE_HUD_APP}" ]; then
    echo ""
    echo "5) Installing macOS Floating HUD & Menu Bar to ${TARGET_HUD_APP}..."
    pkill -x OrbitUsageHUD >/dev/null 2>&1 || true
    pkill -f "orbit-usage/dist/server.cjs --hud-server" >/dev/null 2>&1 || true
    mkdir -p "${APPS_DIR}"
    rm -rf "${TARGET_HUD_APP}"
    cp -R "${SOURCE_HUD_APP}" "${TARGET_HUD_APP}"
    chmod 755 "${TARGET_HUD_APP}/Contents/MacOS/OrbitUsageHUD"
    xattr -dr com.apple.quarantine "${TARGET_HUD_APP}" >/dev/null 2>&1 || true
    if [ "${NO_LAUNCH}" -eq 0 ]; then
      open "${TARGET_HUD_APP}" >/dev/null 2>&1 || true
      echo "   Launched Orbit Usage HUD.app"
    fi
  fi
fi

# Hot-reload running Antigravity instance if available
if [ -z "${ANTIGRAVITY_PLUGINS_DIR:-}" ] && [ -n "${ANTIGRAVITY_CSRF_TOKEN:-}" ] && command -v curl >/dev/null 2>&1; then
  LS_ADDR="${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}"
  curl -sf -X POST "http://${LS_ADDR}/exa.language_server_pb.LanguageServerService/GetAllPlugins" \
    -H "Content-Type: application/json" -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" -d '{}' >/dev/null 2>&1 || true
  curl -sf -X POST "http://${LS_ADDR}/exa.language_server_pb.LanguageServerService/RefreshMcpServers" \
    -H "Content-Type: application/json" -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" -d '{}' >/dev/null 2>&1 || true
fi

if [ -f "${TARGET_DIR}/bin/verify.mjs" ]; then
  if [ "${SKIP_LIVE}" -eq 1 ] || [ -n "${ANTIGRAVITY_PLUGINS_DIR:-}" ]; then
    "${NODE_BIN}" "${TARGET_DIR}/bin/verify.mjs" --plugin-dir "${TARGET_DIR}" --apps-dir "${APPS_DIR}" --skip-live || true
  else
    "${NODE_BIN}" "${TARGET_DIR}/bin/verify.mjs" --plugin-dir "${TARGET_DIR}" --apps-dir "${APPS_DIR}" || true
  fi
fi

echo "============================================================"
echo "  Installation Complete!"
echo "  - Antigravity IDE: Click 'Orbit Usage' under Plugins"
echo "  - Terminal CLI   : orbit-usage (or orbit-usage --demo)"
echo "  - Local Web App  : orbit-usage web --port 4318"
echo "============================================================"
