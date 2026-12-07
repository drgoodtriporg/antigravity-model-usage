#!/bin/sh
# Universal Node.js launcher for ORBIT MCP Server & macOS HUD Bridge.
# Prioritizes the verified absolute Node binary path written by install.sh.

set -e

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PLUGIN_ROOT="$(CDPATH= cd -- "${SCRIPT_DIR}/.." && pwd)"
SERVER_FILE="${PLUGIN_ROOT}/dist/server.cjs"
SAVED_NODE_FILE="${SCRIPT_DIR}/node_path.txt"

find_node() {
  if [ -f "${SAVED_NODE_FILE}" ]; then
    SAVED="$(head -n 1 "${SAVED_NODE_FILE}" 2>/dev/null || true)"
    if [ -n "${SAVED}" ] && [ -x "${SAVED}" ]; then
      printf '%s\n' "${SAVED}"
      return 0
    fi
  fi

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
    "${HOME}/.mise/shims/node" \
    "/usr/bin/node"
  do
    if [ -x "${candidate}" ]; then
      printf '%s\n' "${candidate}"
      return 0
    fi
  done

  for glob_dir in \
    "${HOME}/.nvm/versions/node" \
    "${HOME}/.local/share/fnm/node-versions" \
    "${HOME}/Library/Application Support/fnm/node-versions"
  do
    if [ -d "${glob_dir}" ]; then
      FOUND="$(find "${glob_dir}" -maxdepth 3 -name node -type f -perm -111 2>/dev/null | sort -V | tail -n 1 || true)"
      if [ -n "${FOUND}" ] && [ -x "${FOUND}" ]; then
        printf '%s\n' "${FOUND}"
        return 0
      fi
    fi
  done

  for brew_node in /opt/homebrew/opt/node*/bin/node /usr/local/opt/node*/bin/node; do
    if [ -x "${brew_node}" ]; then
      printf '%s\n' "${brew_node}"
      return 0
    fi
  done

  return 1
}

NODE_BIN="$(find_node || true)"
if [ -z "${NODE_BIN}" ]; then
  echo "[orbit-usage] Node.js >= 18 not found. Install LTS from https://nodejs.org/" >&2
  exit 1
fi

exec "${NODE_BIN}" "${SERVER_FILE}" "$@"
