import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { McpStdioServer } from './mcp-stdio.mjs';
import {
  collectUsageStats,
  calibrateFromOfficialPct,
  updateSettings,
  markTasksRead,
  resetAllSettings,
  DEFAULT_RANGE,
} from './usage.mjs';
import { VALID_CURRENCY_CODES } from './pricing.mjs';
import { VALID_THEMES } from './config.mjs';

const APP_URI = 'ui://orbit-usage/app.html';

function resolveAssetPath(filename) {
  const scriptDir = path.dirname(path.resolve(process.argv[1] || '.'));
  const candidates = [
    path.join(scriptDir, filename),
    path.join(scriptDir, 'dist', filename),
    path.join(scriptDir, '..', 'plugin', 'dist', filename),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

const APP_HTML_PATH = process.env.ORBIT_USAGE_APP_HTML || resolveAssetPath('app.html');
const HUD_HTML_PATH = process.env.ORBIT_USAGE_HUD_HTML || resolveAssetPath('hud.html');

function fmtNum(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function getArgValue(flag, fallback = null) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }
  const eq = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (eq) return eq.slice(flag.length + 1);
  return fallback;
}

/**
 * Shared HTTP server used by both:
 * - Mode A (`--hud-server`): Secure ephemeral localhost bridge with Bearer token for macOS HUD App
 * - Mode B (`--web`): Standalone local Web Dashboard server (default port 4318)
 */
export async function startHttpServer({
  requireToken = true,
  port = 0,
  host = '127.0.0.1',
  defaultDemo = false,
  emitJsonStdout = false,
} = {}) {
  const token = requireToken ? crypto.randomBytes(24).toString('hex') : 'local-web';

  const responseCache = new Map();
  const inFlight = new Map();

  async function getStatsCoalesced(range, agent, force = false, demo = null) {
    const key = `${range}::${agent}::${demo}`;
    const now = Date.now();
    if (!force) {
      const cached = responseCache.get(key);
      if (cached && now - cached.at < 2500) {
        return cached.data;
      }
      if (inFlight.has(key)) {
        return inFlight.get(key);
      }
    }
    const p = collectUsageStats(range, agent, null, { force, demo })
      .then((data) => {
        responseCache.set(key, { at: Date.now(), data });
        return data;
      })
      .finally(() => {
        inFlight.delete(key);
      });
    inFlight.set(key, p);
    return p;
  }

  function invalidateStatsCache() {
    responseCache.clear();
  }

  function readJsonBody(req) {
    return new Promise((resolve, reject) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 1024 * 1024) reject(new Error('Request body too large'));
      });
      req.on('end', () => {
        try {
          resolve(body ? JSON.parse(body) : {});
        } catch (err) {
          reject(err);
        }
      });
      req.on('error', reject);
    });
  }

  const httpServer = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');

      if (requireToken) {
        const reqToken =
          url.searchParams.get('token') ||
          (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        if (reqToken !== token) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Forbidden' }));
          return;
        }
      }

      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/dashboard')) {
        let html = fs.readFileSync(APP_HTML_PATH, 'utf8');
        if (!requireToken) {
          // Inject HTTP web-mode bootstrap flag so the UI uses /api/* automatically without needing ?token=
          const bootFlag = `<script>window.__ORBIT_WEB_MODE__=true;window.__ORBIT_DEFAULT_DEMO__=${Boolean(defaultDemo)};</script>`;
          html = html.replace('</head>', `${bootFlag}</head>`);
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/hud') {
        let html = fs.readFileSync(HUD_HTML_PATH, 'utf8');
        if (!requireToken) {
          const bootFlag = `<script>window.__ORBIT_WEB_MODE__=true;window.__ORBIT_DEFAULT_DEMO__=${Boolean(defaultDemo)};</script>`;
          html = html.replace('</head>', `${bootFlag}</head>`);
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/health') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, service: 'orbit-usage', version: '1.0.0' }));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/stats') {
        const range = url.searchParams.get('range') || DEFAULT_RANGE;
        const agent = url.searchParams.get('agent') || 'all';
        const force = url.searchParams.get('force') === '1';
        const demoParam = url.searchParams.get('demo');
        const demo =
          demoParam === '1'
            ? true
            : demoParam === '0'
              ? false
              : defaultDemo
                ? true
                : null;
        const stats = await getStatsCoalesced(range, agent, force, demo);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(stats));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/calibrate') {
        const body = await readJsonBody(req);
        invalidateStatsCache();
        const stats = await calibrateFromOfficialPct(body);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(stats));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/settings') {
        const body = await readJsonBody(req);
        invalidateStatsCache();
        const stats = await updateSettings(body);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(stats));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/reset') {
        const body = await readJsonBody(req);
        invalidateStatsCache();
        const stats = await resetAllSettings(body.range, body.agentFilter);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(stats));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/tasks/read') {
        const body = await readJsonBody(req);
        invalidateStatsCache();
        const stats = await markTasksRead(body);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(stats));
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err?.message || 'Internal error' }));
    }
  });

  await new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, host, () => resolve());
  });

  const addr = httpServer.address();
  if (emitJsonStdout) {
    process.stdout.write(`${JSON.stringify({ port: addr.port, token })}\n`);
  } else {
    const base = `http://${host === '0.0.0.0' ? 'localhost' : host}:${addr.port}`;
    console.log(`\n  ORBIT // AI Model Usage & Cost Telemetry`);
    console.log(`  ────────────────────────────────────────`);
    console.log(`  Dashboard : ${base}/`);
    console.log(`  Mini HUD  : ${base}/hud`);
    console.log(`  Stats API : ${base}/api/stats`);
    if (defaultDemo) {
      console.log(`  Data Mode : Sample Telemetry Preview (--demo enabled)`);
    }
    console.log('');
  }

  return { server: httpServer, port: addr.port, token };
}

/**
 * Mode C: Standard Antigravity 2.0 MCP App Server (stdio JSON-RPC 2.0)
 */
async function startMcpServer() {
  const server = new McpStdioServer(
    {
      name: 'orbit-usage',
      version: '1.0.0',
    },
    {
      tools: {},
      resources: {},
    }
  );

  server.setMethodHandler('resources/list', async () => ({
    resources: [
      {
        uri: APP_URI,
        name: 'ORBIT Model Usage Dashboard',
        description:
          'Unified AI agent quota, token telemetry, prompt-cache savings, and API cost dashboard for Antigravity, OpenAI Codex, Claude Code, Gemini CLI & Grok CLI.',
        mimeType: 'text/html;profile=mcp-app',
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  }));

  server.setMethodHandler('resources/read', async (params) => {
    if (params.uri !== APP_URI) {
      throw new Error(`Unknown resource URI: ${params.uri}`);
    }
    const html = fs.readFileSync(APP_HTML_PATH, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
        },
      ],
    };
  });

  server.setMethodHandler('tools/list', async () => ({
    tools: [
      {
        name: 'open_model_usage',
        title: 'Orbit Usage',
        description:
          'Open the ORBIT AI Agent Usage & API Cost Dashboard to inspect live quotas, token consumption, cache savings, and top conversations across Antigravity, Codex, Claude Code, Gemini CLI, and Grok CLI.',
        inputSchema: {
          type: 'object',
          properties: {
            range: {
              type: 'string',
              enum: ['5h', '24h', '7d', '30d', 'all'],
              description: 'Analysis time window: 5h, 24h, 7d, 30d, or all (default 24h).',
            },
            agent: {
              type: 'string',
              enum: [
                'all',
                'antigravity',
                'ag-gemini',
                'ag-claude',
                'codex',
                'claudeCode',
                'geminiCli',
                'grok',
              ],
              description: 'Filter by specific agent or quota pool, or "all".',
            },
          },
        },
        _meta: {
          ui: {
            resourceUri: APP_URI,
          },
          'com.google.antigravity/ui': {
            entrypoints: [
              { type: 'aux_pane', title: 'Orbit Usage' },
              { type: 'global', title: 'Orbit Usage' },
            ],
          },
        },
      },
      {
        name: 'get_usage_data',
        title: 'Get Usage Data',
        description: 'Fetch latest multi-agent usage telemetry and official CLI quotas.',
        inputSchema: {
          type: 'object',
          properties: {
            range: { type: 'string', enum: ['5h', '24h', '7d', '30d', 'all'] },
            agent: {
              type: 'string',
              enum: [
                'all',
                'antigravity',
                'ag-gemini',
                'ag-claude',
                'codex',
                'claudeCode',
                'geminiCli',
                'grok',
              ],
            },
            force: {
              type: 'boolean',
              description: 'Force immediate live quota sync from official agy / grok CLIs.',
            },
            demo: {
              type: 'boolean',
              description: 'Override sample telemetry preview mode.',
            },
          },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
      {
        name: 'calibrate_quota',
        title: 'Calibrate Quota',
        description: 'Align estimated Antigravity or Claude Code quota pools with official remaining percentages.',
        inputSchema: {
          type: 'object',
          properties: {
            gemini5hPct: { type: 'number' },
            gemini7dPct: { type: 'number' },
            claude5hPct: { type: 'number' },
            claude7dPct: { type: 'number' },
            claudeCode5hPct: { type: 'number' },
            claudeCode7dPct: { type: 'number' },
            range: { type: 'string', enum: ['5h', '24h', '7d', '30d', 'all'] },
            agentFilter: { type: 'string' },
          },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
      {
        name: 'save_quota_settings',
        title: 'Save Quota Settings',
        description: 'Save enabled agents, currency, theme, token weighting mode, and pool capacities.',
        inputSchema: {
          type: 'object',
          properties: {
            countMode: { type: 'string', enum: ['weighted', 'non_cache', 'total'] },
            currency: { type: 'string', enum: VALID_CURRENCY_CODES },
            theme: { type: 'string', enum: VALID_THEMES },
            demoMode: { type: 'boolean' },
            enabledAgents: { type: 'object' },
            hud: { type: 'object' },
            gemini5hM: { type: 'number' },
            gemini7dM: { type: 'number' },
            claude5hM: { type: 'number' },
            claude7dM: { type: 'number' },
            claudeCode5hM: { type: 'number' },
            claudeCode7dM: { type: 'number' },
            clearAnchors: { type: 'boolean' },
            range: { type: 'string' },
            agentFilter: { type: 'string' },
          },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
      {
        name: 'mark_tasks_read',
        title: 'Mark Tasks Read',
        description: 'Mark completed background agent tasks as read.',
        inputSchema: {
          type: 'object',
          properties: {
            all: { type: 'boolean' },
            taskId: { type: 'string' },
            range: { type: 'string' },
            agentFilter: { type: 'string' },
          },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
      {
        name: 'reset_quota_settings',
        title: 'Reset Quota Settings',
        description: 'Restore default settings.',
        inputSchema: {
          type: 'object',
          properties: {
            range: { type: 'string' },
            agentFilter: { type: 'string' },
          },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
    ],
  }));

  server.setMethodHandler('tools/call', async (params) => {
    const { name, arguments: args = {} } = params;
    const range = typeof args?.range === 'string' ? args.range : DEFAULT_RANGE;
    const agent =
      typeof args?.agent === 'string' ? args.agent : args?.agentFilter || 'all';

    if (name === 'calibrate_quota') {
      const stats = await calibrateFromOfficialPct({ ...args, range, agentFilter: agent });
      return {
        content: [{ type: 'text', text: 'Official quota percentage calibration saved.' }],
        structuredContent: stats,
      };
    }

    if (name === 'save_quota_settings') {
      const stats = await updateSettings({ ...args, range, agentFilter: agent });
      return {
        content: [{ type: 'text', text: 'ORBIT agent and quota settings updated.' }],
        structuredContent: stats,
      };
    }

    if (name === 'mark_tasks_read') {
      const stats = await markTasksRead({ ...args, range, agentFilter: agent });
      return {
        content: [{ type: 'text', text: 'Marked tasks as read.' }],
        structuredContent: stats,
      };
    }

    if (name === 'reset_quota_settings') {
      const stats = await resetAllSettings(range, agent);
      return {
        content: [{ type: 'text', text: 'Default ORBIT settings restored.' }],
        structuredContent: stats,
      };
    }

    if (name !== 'open_model_usage' && name !== 'get_usage_data') {
      throw new Error(`Unknown tool: ${name}`);
    }

    const stats = await collectUsageStats(range, agent, null, {
      force: Boolean(args?.force),
      demo: args?.demo !== undefined ? Boolean(args.demo) : null,
    });
    const pillSummary = stats.pills
      .map((p) => `${p.name} (${p.primaryLabel}: ${p.pct}% left)`)
      .join('; ');

    const costTxt = stats.costSummary
      ? `, equivalent API value ${stats.costSummary.formattedTotal} (cache saved ${stats.costSummary.formattedCacheSaved})`
      : '';

    return {
      content: [
        {
          type: 'text',
          text: `ORBIT Usage (${stats.range}): ${fmtNum(stats.totalTokens)} tokens across ${stats.totalCalls} calls (${stats.cacheHitRate}% cache hit${costTxt}). Quotas: ${pillSummary || 'no active quota pools detected'}.`,
        },
      ],
      structuredContent: stats,
    };
  });

  await server.start();
}

export function runServerMain() {
  const isHudServer = process.argv.includes('--hud-server');
  const isWebServer = process.argv.includes('--web');

  if (isHudServer) {
    startHttpServer({
      requireToken: true,
      port: 0,
      host: '127.0.0.1',
      emitJsonStdout: true,
    }).catch((err) => {
      console.error('[orbit-usage] HUD bridge fatal error:', err);
      process.exit(1);
    });
  } else if (isWebServer) {
    const port = Number(getArgValue('--port', '4318')) || 4318;
    const host = getArgValue('--host', '127.0.0.1');
    const defaultDemo = process.argv.includes('--demo');
    startHttpServer({
      requireToken: false,
      port,
      host,
      defaultDemo,
      emitJsonStdout: false,
    }).catch((err) => {
      console.error('[orbit-usage] Web server fatal error:', err);
      process.exit(1);
    });
  } else {
    startMcpServer().catch((err) => {
      console.error('[orbit-usage] MCP server fatal error:', err);
      process.exit(1);
    });
  }
}

if (!globalThis.__ORBIT_CLI_ENTRY__) {
  runServerMain();
}
