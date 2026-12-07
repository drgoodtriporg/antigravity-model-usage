# AI-Assisted Installation Prompt (Antigravity 2.0 / Claude Code)

Copy and paste the following prompt into **Antigravity 2.0** after cloning or extracting this repository:

```text
Please install and verify the ORBIT Model Usage (v1.0.0) plugin from this folder:
1. Read `plugin/skills/orbit-usage-setup/SKILL.md` and follow all 4 phases.
2. Run `sh install.sh` (macOS/Linux) or `Install-Windows.bat --silent` (Windows) outside the sandbox so `~/.gemini/config/plugins/orbit-usage` is installed with the verified Node.js path.
3. Check if the official `agy` CLI is installed and signed in (`agy usage --json`), and guide me if sign-in is needed for OFFICIAL LIVE quota sync.
4. Enable `orbit-usage` via `agy plugin enable orbit-usage` and trigger `GetAllPlugins '{}'` + `RefreshMcpServers '{}'` if available.
5. Run `node ~/.gemini/config/plugins/orbit-usage/bin/verify.mjs` and show me the 8-point verification report.
```
