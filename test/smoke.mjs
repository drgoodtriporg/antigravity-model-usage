import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_CURRENCY,
  calculateTokenCost,
  formatCurrencyValue,
  resolveModelPricing,
} from '../src/pricing.mjs';
import {
  scanAntigravity,
  scanCodex,
  scanClaudeCode,
  scanGeminiCli,
  scanGrok,
} from '../src/scanners.mjs';
import { collectUsageStats } from '../src/usage.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

async function runTests() {
  console.log('Running ORBIT smoke tests...');

  // 1. Pricing & Currency Defaults
  assert.equal(DEFAULT_CURRENCY, 'USD', 'Default currency must be USD');
  const opusRate = resolveModelPricing('claude-opus-4-6', 'claudeCode');
  assert.equal(opusRate.input, 5.0);
  assert.equal(opusRate.cacheWrite, 6.25, 'Claude cache write should be 1.25x input');
  const cost = calculateTokenCost('gemini-3.1-pro', 100_000, 900_000, 50_000, 'antigravity');
  assert.ok(cost.totalCostUsd > 0, 'Total cost USD > 0');
  assert.ok(cost.cacheSavedUsd > 0, 'Prompt cache savings > 0');
  assert.equal(formatCurrencyValue(12.5, 'USD'), '$12.50');
  assert.equal(formatCurrencyValue(0.004, 'USD'), '$0.004');
  console.log('  ✓ Pricing & 9-currency formatting');

  // 2. Scanners with Temporary Fixture Logs (including nested Antigravity brain layout)
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-test-'));
  try {
    const nowIso = new Date().toISOString();
    const nowSec = Math.floor(Date.now() / 1000);

    // Nested Antigravity brain transcript
    const agLogs = path.join(
      tmpRoot,
      'brain',
      'v1',
      'default',
      'workspace',
      'conv-1234',
      '.system_generated',
      'logs'
    );
    fs.mkdirSync(agLogs, { recursive: true });
    fs.writeFileSync(
      path.join(agLogs, 'transcript.jsonl'),
      [
        JSON.stringify({
          step_index: 1,
          type: 'USER_INPUT',
          created_at: nowIso,
          content: '<USER_REQUEST>Build ORBIT telemetry dashboard</USER_REQUEST>',
        }),
        JSON.stringify({
          step_index: 2,
          type: 'PLANNER_RESPONSE',
          status: 'DONE',
          created_at: nowIso,
          model: 'gemini-3.1-pro',
          input_tokens: 14000,
          cache_read_tokens: 120000,
          output_tokens: 2400,
          content: 'Done!',
        }),
      ].join('\n') + '\n'
    );

    // Codex session fixture
    const codexDir = path.join(tmpRoot, 'codex', 'sessions', '2026', '12');
    fs.mkdirSync(codexDir, { recursive: true });
    fs.writeFileSync(
      path.join(codexDir, 'rollout-1.jsonl'),
      [
        JSON.stringify({
          timestamp: nowIso,
          type: 'turn_context',
          payload: { model: 'gpt-6.2-sol' },
        }),
        JSON.stringify({
          timestamp: nowIso,
          type: 'event_msg',
          payload: { type: 'user_message', message: 'Optimize SQL query planner' },
        }),
        JSON.stringify({
          timestamp: nowIso,
          type: 'event_msg',
          payload: {
            type: 'token_count',
            rate_limits: {
              plan_type: 'pro',
              primary: { window_minutes: 300, used_percent: 22, resets_at: nowSec + 7200 },
            },
            info: {
              total_token_usage: { total_tokens: 85000 },
              last_token_usage: {
                input_tokens: 80000,
                cached_input_tokens: 70000,
                output_tokens: 5000,
              },
            },
          },
        }),
      ].join('\n') + '\n'
    );

    // Claude Code streaming dedupe fixture
    const claudeDir = path.join(tmpRoot, 'claude', 'projects', 'demo-app');
    fs.mkdirSync(claudeDir, { recursive: true });
    fs.writeFileSync(
      path.join(claudeDir, 'sess-1.jsonl'),
      [
        JSON.stringify({
          type: 'user',
          timestamp: nowIso,
          message: { content: 'Refactor auth middleware' },
        }),
        JSON.stringify({
          type: 'assistant',
          timestamp: nowIso,
          message: {
            id: 'msg_01',
            model: 'claude-sonnet-5',
            usage: {
              input_tokens: 5000,
              cache_creation_input_tokens: 2000,
              cache_read_input_tokens: 40000,
              output_tokens: 3,
            },
          },
        }),
        JSON.stringify({
          type: 'assistant',
          timestamp: nowIso,
          message: {
            id: 'msg_01',
            model: 'claude-sonnet-5',
            usage: {
              input_tokens: 5000,
              cache_creation_input_tokens: 2000,
              cache_read_input_tokens: 40000,
              output_tokens: 1850,
            },
          },
        }),
      ].join('\n') + '\n'
    );

    // Gemini CLI fixture
    const gcliDir = path.join(tmpRoot, 'gcli-tmp', 'proj1');
    fs.mkdirSync(gcliDir, { recursive: true });
    fs.writeFileSync(
      path.join(gcliDir, 'session-abc.json'),
      JSON.stringify({
        sessionId: 'abc',
        messages: [
          { type: 'user', content: 'Generate changelog' },
          {
            type: 'gemini',
            timestamp: nowIso,
            model: 'gemini-3-flash',
            tokens: { input: 20000, cached: 15000, output: 1200, thoughts: 400 },
          },
        ],
      })
    );

    // Grok ACP fixture
    const grokDir = path.join(tmpRoot, 'grok', 'sessions', 'gk-1');
    fs.mkdirSync(grokDir, { recursive: true });
    fs.writeFileSync(
      path.join(grokDir, 'updates.jsonl'),
      [
        JSON.stringify({
          params: {
            _meta: { agentTimestampMs: Date.now() - 5000, streamStartMs: 1001, totalTokens: 12000 },
            update: {
              sessionUpdate: 'agent_message_chunk',
              _meta: { modelId: 'grok-4.5' },
              content: { text: 'Analyzing WebSocket backpressure...' },
            },
          },
        }),
        JSON.stringify({
          params: {
            _meta: { agentTimestampMs: Date.now() - 2000, streamStartMs: 1002, totalTokens: 16500 },
            update: {
              sessionUpdate: 'agent_message_chunk',
              _meta: { modelId: 'grok-4.5' },
              content: { text: 'Completed throughput benchmark.' },
            },
          },
        }),
      ].join('\n') + '\n'
    );

    process.env.ANTIGRAVITY_BRAIN_DIR = path.join(tmpRoot, 'brain');
    process.env.CODEX_HOME_DIR = path.join(tmpRoot, 'codex');
    process.env.CLAUDE_HOME_DIR = path.join(tmpRoot, 'claude');
    process.env.GEMINI_CLI_TMP_DIR = path.join(tmpRoot, 'gcli-tmp');
    process.env.GROK_HOME = path.join(tmpRoot, 'grok');
    process.env.ORBIT_USAGE_DATA_DIR = path.join(tmpRoot, 'data');

    const [ag, cx, cc, gc, gk] = await Promise.all([
      scanAntigravity(null),
      scanCodex(null),
      scanClaudeCode(null),
      scanGeminiCli(null),
      scanGrok(null),
    ]);

    assert.equal(ag.events.length, 1, 'Nested Antigravity brain event parsed');
    assert.equal(ag.conversations[0].title, 'Build ORBIT telemetry dashboard');
    assert.equal(cx.events.length, 1, 'Codex event parsed');
    assert.equal(cx.officialRateLimits?.primary?.used_percent, 22, 'Codex official rate limit');
    assert.equal(cc.events.length, 1, 'Claude streaming chunks deduped to 1 event');
    assert.equal(cc.events[0].outputTokens, 1850, 'Claude final max outputTokens retained');
    assert.equal(gc.events.length, 1, 'Gemini CLI session parsed');
    assert.equal(gk.events.length, 2, 'Grok ACP stream deltas reconstructed');

    const aggregated = await collectUsageStats('24h', 'all');
    assert.equal(aggregated.totalCalls, 6);
    assert.equal(aggregated.costSummary.currency, 'USD');
    assert.ok(aggregated.costSummary.totalUsd > 0);
    console.log('  ✓ All 5 agent scanners & unified usage aggregator');

    // 3. Clean-room build, install.sh, and 8-point verify.mjs
    execFileSync(process.execPath, [path.join(REPO_ROOT, 'build.mjs')], { cwd: REPO_ROOT });
    const cleanPluginsDir = path.join(tmpRoot, 'plugins');
    const cleanBinDir = path.join(tmpRoot, 'bin');
    execFileSync('sh', [path.join(REPO_ROOT, 'install.sh'), '--no-launch', '--skip-live'], {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        ANTIGRAVITY_PLUGINS_DIR: cleanPluginsDir,
        ORBIT_BIN_DIR: cleanBinDir,
      },
    });

    const verifyRes = spawnSync(
      process.execPath,
      [
        path.join(cleanPluginsDir, 'orbit-usage', 'bin', 'verify.mjs'),
        '--plugin-dir',
        path.join(cleanPluginsDir, 'orbit-usage'),
        '--skip-live',
        '--json',
      ],
      { encoding: 'utf8' }
    );
    assert.equal(verifyRes.status, 0, `verify.mjs exited 0: ${verifyRes.stderr}`);
    const report = JSON.parse(verifyRes.stdout);
    const failures = report.results.filter((r) => r.status === 'FAIL');
    assert.equal(failures.length, 0, `Zero verification failures: ${JSON.stringify(failures)}`);
    console.log('  ✓ Clean-room build.mjs + install.sh + 8-point verify.mjs');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  console.log('All ORBIT smoke tests passed!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
