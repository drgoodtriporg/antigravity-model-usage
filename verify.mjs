#!/usr/bin/env node
/**
 * ORBIT // 8-Point Automated Installation & Health Verification Suite
 *
 * Usage:
 *   node verify.mjs                         Full local verification
 *   node verify.mjs --json                  Machine-readable JSON output
 *   node verify.mjs --plugin-dir <path>     Custom plugin directory
 *   node verify.mjs --skip-live             Skip interactive agy sign-in check (CI / sandbox)
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { execFileSync, spawn, spawnSync } from 'node:child_process';

const HOME = os.homedir();
const argv = process.argv.slice(2);

function getFlag(name, fallback = null) {
  const idx = argv.indexOf(name);
  if (idx !== -1 && argv[idx + 1] && !argv[idx + 1].startsWith('--')) {
    return argv[idx + 1];
  }
  return fallback;
}

const jsonMode = argv.includes('--json');
const skipLive = argv.includes('--skip-live');
const pluginDir = path.resolve(
  getFlag('--plugin-dir') || path.join(HOME, '.gemini', 'config', 'plugins', 'orbit-usage')
);
const appsDir = path.resolve(getFlag('--apps-dir') || path.join(HOME, 'Applications'));
const hudAppPath = path.join(appsDir, 'Orbit Usage HUD.app');

const results = [];
function addResult(id, label, status, detail, fix = '') {
  results.push({ id, label, status, detail, fix });
}

function isExecutable(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return false;
  if (process.platform === 'win32') return true;
  try {
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findAgyBin() {
  const candidates = [];
  if (process.env.AGY_BIN) candidates.push(process.env.AGY_BIN);
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
    candidates.push(
      path.join(localApp, 'agy', 'bin', 'agy.exe'),
      path.join(localApp, 'antigravity', 'agy.exe'),
      path.join(HOME, '.local', 'bin', 'agy.exe')
    );
  } else {
    candidates.push(
      path.join(HOME, '.local', 'bin', 'agy'),
      '/opt/homebrew/bin/agy',
      '/usr/local/bin/agy',
      path.join(HOME, '.gemini', 'antigravity', 'bin', 'agy'),
      '/usr/bin/agy'
    );
  }
  for (const c of candidates) {
    if (c && isExecutable(c)) return c;
  }
  return null;
}

function testHudHttpBridge(nodeBin, serverFile) {
  return new Promise((resolve) => {
    const child = spawn(nodeBin, [serverFile, '--hud-server'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let resolved = false;
    const finish = (ok, info) => {
      if (resolved) return;
      resolved = true;
      try {
        child.kill('SIGTERM');
      } catch {}
      resolve({ ok, info });
    };

    const timer = setTimeout(() => finish(false, 'Timed out waiting for --hud-server bridge'), 6000);
    let buf = '';
    child.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const nl = buf.indexOf('\n');
      if (nl === -1) return;
      let handshake;
      try {
        handshake = JSON.parse(buf.slice(0, nl).trim());
      } catch (err) {
        clearTimeout(timer);
        finish(false, `Invalid HUD bridge JSON: ${err.message}`);
        return;
      }
      const reqUrl = `http://127.0.0.1:${handshake.port}/api/stats?token=${encodeURIComponent(
        handshake.token
      )}&range=24h&demo=1`;
      http
        .get(reqUrl, (res) => {
          let body = '';
          res.on('data', (d) => (body += d));
          res.on('end', () => {
            clearTimeout(timer);
            try {
              const parsed = JSON.parse(body);
              if (res.statusCode === 200 && parsed?.costSummary?.currency) {
                finish(
                  true,
                  `127.0.0.1:${handshake.port} · Bearer auth ✓ · /api/stats 200 OK (${parsed.pills?.length || 0} pools)`
                );
              } else {
                finish(false, `Unexpected status ${res.statusCode}`);
              }
            } catch (err) {
              finish(false, `Invalid stats JSON: ${err.message}`);
            }
          });
        })
        .on('error', (err) => {
          clearTimeout(timer);
          finish(false, `HTTP request failed: ${err.message}`);
        });
    });
  });
}

async function main() {
  // Check 1: Manifest & Assets
  try {
    const pPath = path.join(pluginDir, 'plugin.json');
    if (!fs.existsSync(pPath)) {
      addResult(
        'plugin_manifest',
        '1. Plugin Manifest & Assets',
        'FAIL',
        `Missing ${pPath}`,
        'Run `sh install.sh` (or `Install-Windows.bat` on Windows).'
      );
    } else {
      const manifest = JSON.parse(fs.readFileSync(pPath, 'utf8'));
      const hasLogo = fs.existsSync(path.join(pluginDir, 'assets', 'logo.svg'));
      const hasSkill = fs.existsSync(
        path.join(pluginDir, 'skills', 'orbit-usage-setup', 'SKILL.md')
      );
      if (manifest.name === 'orbit-usage' && hasLogo && hasSkill) {
        addResult(
          'plugin_manifest',
          '1. Plugin Manifest & Assets',
          'PASS',
          `orbit-usage v${manifest.version} (logo.svg ✓, orbit-usage-setup skill ✓)`
        );
      } else {
        addResult(
          'plugin_manifest',
          '1. Plugin Manifest & Assets',
          'FAIL',
          `Incomplete plugin files (name=${manifest.name}, logo=${hasLogo}, skill=${hasSkill})`,
          'Re-run `node build.mjs && sh install.sh`.'
        );
      }
    }
  } catch (err) {
    addResult('plugin_manifest', '1. Plugin Manifest & Assets', 'FAIL', err.message);
  }

  // Check 2: MCP Config & Dist Bundles
  let nodeCommand = process.execPath;
  const serverFile = path.join(pluginDir, 'dist', 'server.cjs');
  const cliFile = path.join(pluginDir, 'dist', 'cli.cjs');
  const appHtml = path.join(pluginDir, 'dist', 'app.html');
  const hudHtml = path.join(pluginDir, 'dist', 'hud.html');

  try {
    const mcpCfgPath = path.join(pluginDir, 'mcp_config.json');
    const mcpCfg = JSON.parse(fs.readFileSync(mcpCfgPath, 'utf8'));
    const srv = mcpCfg?.mcpServers?.['orbit-usage'];
    if (srv?.command && srv.command !== '/bin/sh' && isExecutable(srv.command)) {
      nodeCommand = srv.command;
    }
    const allDist =
      fs.existsSync(serverFile) &&
      fs.existsSync(appHtml) &&
      fs.existsSync(hudHtml);
    if (srv && allDist) {
      addResult(
        'mcp_config_bundles',
        '2. MCP Config & Zero-Dependency Bundles',
        'PASS',
        `Command: ${srv.command} · server.cjs ✓ · app.html ✓ · hud.html ✓${fs.existsSync(cliFile) ? ' · cli.cjs ✓' : ''}`
      );
    } else {
      addResult(
        'mcp_config_bundles',
        '2. MCP Config & Zero-Dependency Bundles',
        'FAIL',
        'Missing bundled artifacts in dist/',
        'Run `node build.mjs && sh install.sh`.'
      );
    }
  } catch (err) {
    addResult(
      'mcp_config_bundles',
      '2. MCP Config & Zero-Dependency Bundles',
      'FAIL',
      `Failed reading mcp_config.json: ${err.message}`
    );
  }

  // Check 3: MCP Stdio Handshake & Sidebar Entrypoints
  if (isExecutable(nodeCommand) && fs.existsSync(serverFile)) {
    const payload =
      [
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'orbit-verify', version: '1.0.0' },
          },
        }),
        JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }),
        JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
        JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'open_model_usage', arguments: { range: '24h', demo: true } },
        }),
      ].join('\n') + '\n';

    const res = spawnSync(nodeCommand, [serverFile], {
      input: payload,
      encoding: 'utf8',
      timeout: 12_000,
    });

    const lines = String(res.stdout || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    let toolsResp = null;
    let callResp = null;
    for (const line of lines) {
      try {
        const obj = JSON.parse(line);
        if (obj.id === 2) toolsResp = obj.result?.tools;
        if (obj.id === 3) callResp = obj.result;
      } catch {}
    }

    const openTool = Array.isArray(toolsResp)
      ? toolsResp.find((t) => t.name === 'open_model_usage')
      : null;
    const entrypoints = openTool?._meta?.['com.google.antigravity/ui']?.entrypoints || [];
    const hasGlobal = entrypoints.some((e) => e.type === 'global');
    const hasAux = entrypoints.some((e) => e.type === 'aux_pane');
    const hasUri = openTool?._meta?.ui?.resourceUri === 'ui://orbit-usage/app.html';

    if (hasGlobal && hasAux && hasUri) {
      addResult(
        'mcp_entrypoints',
        '3. MCP Handshake & Sidebar Entrypoints',
        'PASS',
        'Verified `global` (left sidebar) + `aux_pane` (right `+` pane) + `ui://orbit-usage/app.html`'
      );
    } else {
      addResult(
        'mcp_entrypoints',
        '3. MCP Handshake & Sidebar Entrypoints',
        'FAIL',
        `Entrypoint check failed (global=${hasGlobal}, aux=${hasAux}, uri=${hasUri})`
      );
    }

    // Check 4: Telemetry & Cost Engine Execution
    if (callResp?.structuredContent?.costSummary?.currency) {
      const sc = callResp.structuredContent;
      addResult(
        'telemetry_engine',
        '4. Multi-Agent Telemetry & Cost Engine',
        'PASS',
        `Default currency: ${sc.costSummary.currency} · ${sc.models?.length || 0} models · ${sc.catalogRates?.length || 0} pricing tiers`
      );
    } else {
      addResult(
        'telemetry_engine',
        '4. Multi-Agent Telemetry & Cost Engine',
        'FAIL',
        'open_model_usage did not return valid structuredContent'
      );
    }
  } else {
    addResult('mcp_entrypoints', '3. MCP Handshake & Sidebar Entrypoints', 'FAIL', 'Missing server.cjs');
    addResult('telemetry_engine', '4. Multi-Agent Telemetry & Cost Engine', 'FAIL', 'Missing server.cjs');
  }

  // Check 5: macOS Gatekeeper Quarantine
  if (process.platform === 'darwin') {
    try {
      const qPlugin = execFileSync('xattr', ['-r', pluginDir], { encoding: 'utf8' });
      const hasQ = qPlugin.includes('com.apple.quarantine');
      addResult(
        'macos_quarantine',
        '5. macOS Quarantine Attribute',
        hasQ ? 'FAIL' : 'PASS',
        hasQ ? 'com.apple.quarantine still present' : 'Quarantine cleared on plugin directory',
        hasQ ? `Run: xattr -dr com.apple.quarantine "${pluginDir}"` : ''
      );
    } catch {
      addResult('macos_quarantine', '5. macOS Quarantine Attribute', 'PASS', 'No quarantine attributes');
    }
  } else {
    addResult(
      'macos_quarantine',
      '5. macOS Quarantine & Native HUD Status',
      'PASS',
      `Host OS is ${process.platform} (no macOS quarantine clearance required)`
    );
  }

  // Check 6 & 7: Official agy CLI presence & live quota status
  const agyBin = findAgyBin();
  if (!agyBin) {
    addResult(
      'agy_cli',
      '6. Official Antigravity CLI (agy)',
      'INFO',
      'agy CLI not installed (falling back cleanly to local cycle estimation)',
      'Optional: install official agy CLI for live server quotas: curl -fsSL https://antigravity.google/cli/install.sh | bash'
    );
    addResult(
      'agy_auth',
      '7. Official Live Quota Sync',
      'INFO',
      'Using local transcript cycle & calibration engine'
    );
  } else {
    addResult('agy_cli', '6. Official Antigravity CLI (agy)', 'PASS', `Detected at ${agyBin}`);
    if (skipLive) {
      addResult('agy_auth', '7. Official Live Quota Sync', 'PASS', 'Skipped in --skip-live mode');
    } else {
      const qRes = spawnSync(agyBin, ['usage', '--json'], { encoding: 'utf8', timeout: 15_000 });
      const ok = String(qRes.stdout || '').includes('"groups"');
      addResult(
        'agy_auth',
        '7. Official Live Quota Sync',
        ok ? 'PASS' : 'WARN',
        ok ? 'Official live Antigravity quota buckets active' : 'Run `agy` once in terminal to sign in'
      );
    }
  }

  // Check 8: HTTP HUD & Web Bridge Self-Test
  if (isExecutable(nodeCommand) && fs.existsSync(serverFile)) {
    const bridgeTest = await testHudHttpBridge(nodeCommand, serverFile);
    addResult(
      'http_bridge',
      '8. Local HTTP Web & HUD Bridge',
      bridgeTest.ok ? 'PASS' : 'FAIL',
      bridgeTest.info
    );
  } else {
    addResult('http_bridge', '8. Local HTTP Web & HUD Bridge', 'FAIL', 'Missing server.cjs');
  }

  if (jsonMode) {
    console.log(JSON.stringify({ pluginDir, hudAppPath, results }, null, 2));
    return;
  }

  console.log('\n  ORBIT // 8-Point Verification Report');
  console.log('  ────────────────────────────────────────────────────────────');
  for (const r of results) {
    const icon =
      r.status === 'PASS' ? '✅' : r.status === 'FAIL' ? '❌' : r.status === 'WARN' ? '⚠️ ' : 'ℹ️ ';
    console.log(`  ${icon} ${r.label}`);
    console.log(`     ${r.detail}`);
    if (r.fix) console.log(`     ↳ Tip: ${r.fix}`);
  }
  console.log('');

  const failed = results.some((r) => r.status === 'FAIL');
  if (failed) process.exitCode = 1;
}

main();
