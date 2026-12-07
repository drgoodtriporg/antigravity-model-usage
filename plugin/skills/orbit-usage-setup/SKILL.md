---
name: orbit-usage-setup
description: Install, verify, or repair the ORBIT AI Agent Model Usage & API Cost Telemetry plugin for Antigravity 2.0, including Node.js path binding, official agy CLI live quota setup, sidebar registration, and 8-point verification.
---

# ORBIT // Model Usage Setup & Verification Skill

Follow all 4 phases in order whenever a user asks to install, repair, or verify **ORBIT Model Usage**:

## Phase 1: Install Plugin & Bind Verified Node.js Path

Run the installer script outside the sandbox so it can write to `~/.gemini/config/plugins/orbit-usage` (and `~/Applications/Orbit Usage HUD.app` on macOS):

- **macOS / Linux**:
  ```bash
  sh install.sh
  ```
- **Windows**:
  ```cmd
  Install-Windows.bat --silent
  ```

## Phase 2: Enable Official Live Antigravity Quotas (`agy` CLI)

Check whether the official Antigravity CLI (`agy`) is installed and signed in:

```bash
agy usage --json
```

If `agy` is missing, guide the user to install and sign in once with the same Google account used in Antigravity 2.0:
- **macOS / Linux**: `curl -fsSL https://antigravity.google/cli/install.sh | bash && agy`
- **Windows (PowerShell)**: `irm https://antigravity.google/cli/install.ps1 | iex`

## Phase 3: Enable & Hot-Reload Sidebar Icon in Antigravity 2.0

If `agy` is installed, enable the plugin:
```bash
agy plugin enable orbit-usage
```

If `ANTIGRAVITY_CSRF_TOKEN` is present in the environment, trigger `GetAllPlugins` and `RefreshMcpServers` against the local language server (`ANTIGRAVITY_LS_ADDRESS`), or instruct the user to restart Antigravity once so **Orbit Usage** appears under **Plugins** in the left sidebar and in the right `+` auxiliary menu.

## Phase 4: Run the 8-Point Automated Verification Suite

Always run the verification script and share the 8-point report with the user:

```bash
node ~/.gemini/config/plugins/orbit-usage/bin/verify.mjs
```
