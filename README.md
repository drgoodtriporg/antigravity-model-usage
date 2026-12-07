# Antigravity Model Usage

> **Zero-dependency multi-agent quota & token usage monitor, web dashboard, macOS floating HUD, and terminal CLI** built for **Antigravity 2.0**, **OpenAI Codex**, **Claude Code**, **Gemini CLI**, and **Grok CLI**.

[![Version](https://img.shields.io/badge/version-v1.0.0-38bdf8?style=flat-square&labelColor=0e131b)](https://github.com/drgoodtriporg/antigravity-model-usage)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0%20npm%20packages-10b981?style=flat-square&labelColor=0e131b)](#quick-start-installation)
[![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-f59e0b?style=flat-square&labelColor=0e131b)](#quick-start-installation)
[![License: MIT](https://img.shields.io/badge/license-MIT-94a3b8?style=flat-square&labelColor=0e131b)](LICENSE)

---

## Overview

When working across multiple AI coding agents simultaneously, remaining quotas and token usage live in separate silos. **Antigravity Model Usage** brings all five major AI agent ecosystems into one usage-first dashboard—putting **live remaining quotas, reset countdowns, token volume, and cache hit rates first**, with optional equivalent API cost breakdowns in **USD** (+ 8 other currencies) secondary.

| Agent / Tool | Quota Source | Local Telemetry Source |
| :--- | :--- | :--- |
| **Antigravity 2.0** (Gemini & Claude/3P pools) | Live official `agy usage --json` (`OFFICIAL LIVE`) + fixed-cycle fallback & 1-click calibration | `~/.gemini/**/brain/**/.system_generated/logs/transcript.jsonl` |
| **OpenAI Codex CLI** | Official `rate_limits` embedded in Codex session logs (`OFFICIAL LIVE`) | `~/.codex/sessions/**/*.jsonl` (O(log N) binary search + incremental tail reader for multi-GB logs) |
| **Claude Code CLI** | Fixed-cycle 5h / 7d window estimator + calibration | `~/.claude/projects/**/*.jsonl` (streaming `message.id` deduplication + 1.25× cache-write pricing) |
| **Google Gemini CLI** | Pay-as-you-go / CLI session telemetry | `~/.gemini/tmp/**/session-*.json` |
| **xAI Grok CLI** | Official `grok usage --json` (`OFFICIAL LIVE`) + local fallback | `~/.grok/sessions/**/updates.jsonl` (ACP `streamStartMs` delta reconstruction) |

---

## Key Capabilities

- **True Equivalent API Cost & Cache Savings (USD Default + 9 Currencies)**: Breaks every LLM turn into *Fresh Input*, *Cache Write*, *Cache Read*, and *Output / Reasoning* tokens against public per-1M API pricing, quantifying both real API value and how much Prompt Caching saved you across **USD, EUR, GBP, CAD, AUD, JPY, HKD, TWD, and CNY**.
- **Four Synchronized Entrypoints**:
  1. **Antigravity 2.0 Native Plugin**: Left sidebar **Orbit Usage** full dashboard + right `+` auxiliary pane (**Mini Mode** for side-by-side coding).
  2. **Standalone Local Web Dashboard**: Launch `orbit-usage web --port 4318` in any browser on macOS, Linux, or Windows.
  3. **Native macOS Floating HUD & Menu Bar (`Orbit Usage HUD.app`)**: Borderless global hover-expand capsule + live menu bar readout (`G:78% · C:54% · X:74% · ▶2`).
  4. **Terminal CLI (`orbit-usage`)**: Instant ANSI quota bars, cost summary, and top models right in your shell.
- **Three Tactile Color Themes**: Switch live between **Obsidian** (midnight slate), **Carbon** (warm studio graphite), and **Daylight** (high-contrast light mode).
- **Built-in Demo Telemetry Mode**: Toggle **Demo Data** (`--demo`) on a fresh machine to explore multi-agent timelines, quota meters, and model breakdowns immediately.

---

## Architecture

```mermaid
flowchart LR
  subgraph Sources["Local Logs & Official CLIs"]
    AG["Antigravity Logs + agy CLI"]
    CX["OpenAI Codex JSONL"]
    CC["Claude Code JSONL"]
    GC["Gemini CLI Sessions"]
    GK["Grok CLI + ACP Logs"]
  end

  subgraph Core["ORBIT Zero-Dep Node.js Engine"]
    SC["Incremental Scanners & Disk Cache"]
    PR["API Pricing & 9-Currency Engine"]
    QT["5h / 7d Cycle & Calibration Engine"]
  end

  subgraph Surfaces["4 Synchronized Interfaces"]
    MCP["Antigravity 2.0 MCP App"]
    WEB["Local Web Dashboard (:4318)"]
    HUD["macOS Floating HUD & Menu Bar"]
    CLI["Terminal CLI (orbit-usage)"]
  end

  AG & CX & CC & GC & GK --> SC --> QT
  SC --> PR --> QT
  QT --> MCP & WEB & HUD & CLI
```

---

## Quick-Start Installation

> **Prerequisite**: **Node.js 18+** ([nodejs.org](https://nodejs.org/)). **Zero `npm install` required**—all bundles run using pure Node.js built-in modules.

### Option 1: One-Line Terminal Install (macOS / Linux)

```bash
git clone https://github.com/drgoodtriporg/antigravity-model-usage.git && sh antigravity-model-usage/install.sh
```

### Option 2: Double-Click Installer (macOS & Windows)

- **macOS**: Double-click **`Install-Mac.command`**. Installs the Antigravity 2.0 plugin, compiles/installs `~/Applications/Orbit Usage HUD.app` (when Xcode Command Line Tools are available), clears macOS quarantine flags, and launches the desktop HUD.
- **Windows**: Double-click **`Install-Windows.bat`**. Installs the Antigravity 2.0 plugin and binds your verified `node.exe` path into `mcp_config.json`.

### Option 3: Let Antigravity Install & Verify Automatically

Paste the prompt in [`INSTALL_FOR_AI.md`](INSTALL_FOR_AI.md) directly into an Antigravity 2.0 chat. It executes the built-in `orbit-usage-setup` skill and prints the 8-point verification report.

---

## Usage Commands

### Terminal CLI
```bash
# 24-hour live usage summary & quota bars
orbit-usage

# 7-day breakdown across all agents
orbit-usage --range 7d

# Preview with rich synthetic multi-agent telemetry
orbit-usage --demo

# Export machine-readable JSON
orbit-usage --json
```

### Standalone Local Web Dashboard
```bash
# Start interactive web dashboard at http://127.0.0.1:4318
orbit-usage web --port 4318

# Start with sample telemetry pre-enabled
orbit-usage web --port 4318 --demo
```

### Unlock Official Live Antigravity Quotas (`OFFICIAL LIVE`)
Install the official Antigravity CLI (`agy`) and sign in once with the same Google account as your IDE:
```bash
# macOS / Linux
curl -fsSL https://antigravity.google/cli/install.sh | bash
agy
```
*(On Windows PowerShell: `irm https://antigravity.google/cli/install.ps1 | iex`)*

---

## Development & Verification

Because ORBIT uses a built-in zero-dependency module bundler ([`build.mjs`](build.mjs)), no `npm install` is needed even when modifying source files under [`src/`](src/):

```bash
# Rebuild plugin/dist/server.cjs, plugin/dist/cli.cjs, and plugin/dist/app.html
npm run build

# Package cross-platform release archive into release/
npm run pack

# Run automated smoke tests (pricing, scanners, MCP handshake, clean-room install)
npm test

# Run the 8-point installation health check
node verify.mjs
```

### Uninstalling
- **macOS / Linux**: `sh uninstall.sh` (or double-click `Uninstall-Mac.command`)
- **Windows**: Double-click `Uninstall-Windows.bat`

---

## Credits & License

Inspired by [Toolsai/antigravity-model-usage](https://github.com/Toolsai/antigravity-model-usage), re-architected as a zero-dependency English telemetry suite with triple-mode server runtime, terminal CLI, USD + 9-currency pricing, recursive brain log discovery, and Obsidian/Carbon/Daylight theming.

Released under the [MIT License](LICENSE).
