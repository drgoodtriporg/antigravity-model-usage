#!/bin/sh
# Compiles the native macOS Orbit Usage HUD.app bundle from macos-src/main.swift
# using built-in Xcode Command Line Tools (`swiftc`).

set -e

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
REPO_ROOT="$(CDPATH= cd -- "${SCRIPT_DIR}/.." && pwd)"
OUT_DIR="${1:-${REPO_ROOT}/macos}"
APP_BUNDLE="${OUT_DIR}/Orbit Usage HUD.app"

if [ "$(uname -s)" != "Darwin" ]; then
  echo "Skipping macOS native HUD compilation (non-macOS host)."
  exit 0
fi

if ! command -v swiftc >/dev/null 2>&1; then
  echo "swiftc not found (install Xcode Command Line Tools with: xcode-select --install)."
  exit 1
fi

mkdir -p "${APP_BUNDLE}/Contents/MacOS" "${APP_BUNDLE}/Contents/Resources"
cp "${SCRIPT_DIR}/Info.plist" "${APP_BUNDLE}/Contents/Info.plist"

echo "Compiling native Orbit Usage HUD.app with swiftc..."
swiftc -O \
  "${SCRIPT_DIR}/main.swift" \
  -framework Cocoa \
  -framework WebKit \
  -o "${APP_BUNDLE}/Contents/MacOS/OrbitUsageHUD"

chmod 755 "${APP_BUNDLE}/Contents/MacOS/OrbitUsageHUD"
codesign --force --deep --sign - "${APP_BUNDLE}" >/dev/null 2>&1 || true
echo "Built ${APP_BUNDLE}"
