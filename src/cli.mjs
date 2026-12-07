#!/usr/bin/env node
/**
 * ORBIT // Terminal CLI (`orbit-usage`)
 * Quick terminal telemetry readout + local web server launcher.
 */
import { collectUsageStats, DEFAULT_RANGE } from './usage.mjs';
import { formatCurrencyValue } from './pricing.mjs';

const argv = process.argv.slice(2);

function getFlag(name, fallback = null) {
  const idx = argv.indexOf(name);
  if (idx !== -1 && argv[idx + 1] && !argv[idx + 1].startsWith('--')) {
    return argv[idx + 1];
  }
  const eq = argv.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  return fallback;
}

function fmtTok(n) {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return String(v);
}

function fmtReset(ms) {
  if (ms === null || ms === undefined) return 'full';
  const mins = Math.max(1, Math.ceil(ms / 60_000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

function bar(pct, width = 18) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const filled = Math.round((clamped / 100) * width);
  return `${'█'.repeat(filled)}${'░'.repeat(Math.max(0, width - filled))}`;
}

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  amber: '\x1b[33m',
  red: '\x1b[31m',
};

function colorByStatus(status) {
  if (status === 'danger') return C.red;
  if (status === 'warning') return C.amber;
  return C.green;
}

async function runCli() {
  const sub = argv.find((a) => !a.startsWith('-')) || 'status';

  if (sub === 'help' || argv.includes('--help') || argv.includes('-h')) {
    console.log(`
${C.bold}ORBIT // AI Model Usage & Cost Telemetry CLI${C.reset}

Usage:
  orbit-usage [status] [--range 5h|24h|7d|30d|all] [--agent all|antigravity|codex|claudeCode|geminiCli|grok] [--demo] [--json]
  orbit-usage web [--port 4318] [--host 127.0.0.1] [--demo]

Examples:
  orbit-usage                       Show 24h usage summary & live agent quotas
  orbit-usage --range 7d            Show 7-day breakdown across all AI agents
  orbit-usage --demo                Preview with sample multi-agent telemetry
  orbit-usage web --port 4318       Start interactive local web dashboard
`);
    return;
  }

  if (sub === 'web') {
    globalThis.__ORBIT_CLI_ENTRY__ = true;
    const { startHttpServer } = await import('./server.mjs');
    const port = Number(getFlag('--port', '4318')) || 4318;
    const host = getFlag('--host', '127.0.0.1');
    const defaultDemo = argv.includes('--demo');
    await startHttpServer({
      requireToken: false,
      port,
      host,
      defaultDemo,
      emitJsonStdout: false,
    });
    return;
  }

  const range = getFlag('--range', DEFAULT_RANGE);
  const agent = getFlag('--agent', 'all');
  const demo = argv.includes('--demo') ? true : null;
  const force = argv.includes('--force');

  const stats = await collectUsageStats(range, agent, null, { force, demo });

  if (argv.includes('--json')) {
    console.log(JSON.stringify(stats, null, 2));
    return;
  }

  const curr = stats.costSummary?.currency || 'USD';
  console.log('');
  console.log(
    `  ${C.bold}${C.cyan}ORBIT // MODEL USAGE TELEMETRY${C.reset}  ${C.dim}[Window: ${stats.range.toUpperCase()} · Currency: ${curr}${stats.demoMode ? ' · DEMO DATA' : ''}]${C.reset}`
  );
  console.log(`  ${C.dim}${'─'.repeat(68)}${C.reset}`);

  // Summary strip
  console.log(
    `  ${C.bold}Equivalent API Cost:${C.reset} ${C.green}${stats.costSummary.formattedTotal}${C.reset}   ` +
      `${C.bold}Cache Saved:${C.reset} ${C.cyan}${stats.costSummary.formattedCacheSaved}${C.reset} (${stats.costSummary.savingsPct}%)`
  );
  console.log(
    `  ${C.bold}Total Tokens:${C.reset} ${fmtTok(stats.totalTokens)} ` +
      `${C.dim}(In: ${fmtTok(stats.inputTokens)} · Cache: ${fmtTok(stats.cacheReadTokens)} · Out: ${fmtTok(stats.outputTokens)})${C.reset}`
  );
  console.log(
    `  ${C.bold}Activity:${C.reset} ${stats.totalCalls} calls across ${stats.totalConversations} sessions · ${stats.cacheHitRate}% prompt cache hit`
  );
  console.log('');

  // Quota pools
  console.log(`  ${C.bold}ACTIVE QUOTA POOLS${C.reset}`);
  if (stats.pills.length === 0) {
    console.log(`  ${C.dim}No active local agent logs detected yet (try --demo to preview).${C.reset}`);
  } else {
    for (const p of stats.pills) {
      const col = colorByStatus(p.status);
      const srcTag = p.isOfficial ? 'OFFICIAL LIVE' : p.isCalibrated ? 'CALIBRATED' : 'ESTIMATED';
      const sec =
        p.secondaryPct !== null && p.secondaryPct !== undefined
          ? ` · ${p.secondaryLabel}: ${p.secondaryPct}%`
          : '';
      console.log(
        `  ${p.name.padEnd(26)} ${col}${bar(p.pct)} ${String(p.pct).padStart(3)}%${C.reset} ` +
          `${C.dim}(${p.primaryLabel} reset: ${fmtReset(p.refreshInMs)}${sec}) [${srcTag}]${C.reset}`
      );
    }
  }
  console.log('');

  // Models table
  if (stats.models.length > 0) {
    console.log(`  ${C.bold}MODEL COST & TOKEN BREAKDOWN${C.reset}`);
    for (const m of stats.models.slice(0, 8)) {
      const costStr = formatCurrencyValue(m.costUsd, curr);
      console.log(
        `  ${m.name.padEnd(24)} ${C.dim}${m.agentName.padEnd(14)}${C.reset} ` +
          `${costStr.padStart(10)}  ${fmtTok(m.totalTokens).padStart(9)} tok  ` +
          `${C.dim}(${String(m.calls).padStart(3)} calls · ${m.cacheHitPct}% cache)${C.reset}`
      );
    }
    console.log('');
  }
}

runCli().catch((err) => {
  console.error('[orbit-usage] CLI error:', err);
  process.exit(1);
});
