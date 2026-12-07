/**
 * ORBIT // Realistic Multi-Agent Sample Telemetry Generator
 * ------------------------------------------------------------------
 * Provides deterministic, time-relative synthetic agent events & official
 * quota snapshots when Demo Mode is enabled so users can explore every
 * chart, filter, currency, and quota pool on a fresh machine.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function buildDemoTelemetry(now = Date.now(), scanCutoffMs = null) {
  const filterByCutoff = (events) =>
    scanCutoffMs === null ? events : events.filter((e) => e.ts >= scanCutoffMs);

  // Deterministic pseudo-random helper
  const seeded = (seed) => {
    const x = Math.sin(seed * 9301 + 49297) * 233280;
    return x - Math.floor(x);
  };

  function makeSessionEvents(agent, convId, model, baseAgesHours, scale = 1.0) {
    const out = [];
    for (let i = 0; i < baseAgesHours.length; i++) {
      const h = baseAgesHours[i];
      const ts = Math.round(now - h * HOUR);
      const r1 = seeded(i * 17 + convId.length * 7 + h);
      const r2 = seeded(i * 31 + convId.charCodeAt(3) + h);
      const inputTokens = Math.round((8_500 + r1 * 24_000) * scale);
      const cacheReadTokens = Math.round((75_000 + r2 * 260_000) * scale);
      const cacheWriteTokens =
        agent === 'claudeCode' ? Math.round((3_000 + r1 * 9_000) * scale) : 0;
      const outputTokens = Math.round((1_400 + r2 * 5_600) * scale);
      out.push({
        agent,
        convId,
        ts,
        model,
        inputTokens,
        cacheWriteTokens,
        cacheReadTokens,
        outputTokens,
      });
    }
    return out;
  }

  // 1. Antigravity Sessions (Gemini + Claude pools)
  const agSessions = [
    {
      id: 'ag:demo-orbit-telemetry',
      title: 'Build ORBIT multi-agent model usage dashboard & MCP server',
      model: 'gemini-3.1-pro',
      ages: [0.12, 0.28, 0.45, 0.7, 1.1, 1.4, 1.9, 2.3],
      scale: 1.35,
      taskState: 'running',
    },
    {
      id: 'ag:demo-rust-query-planner',
      title: 'Optimize distributed SQL query planner join ordering in Rust',
      model: 'claude-opus-4-6',
      ages: [1.6, 2.1, 2.8, 3.4, 6.2, 7.0],
      scale: 0.85,
      taskState: 'idle',
    },
    {
      id: 'ag:demo-auth-oauth-pkce',
      title: 'Refactor OAuth 2.1 PKCE token exchange & session rotation',
      model: 'gemini-4-neon',
      ages: [4.2, 5.5, 8.4, 12.2, 16.5, 22.0, 38.0, 62.0],
      scale: 1.15,
      taskState: 'idle',
    },
    {
      id: 'ag:demo-design-system-audit',
      title: 'Audit component accessibility contrast & keyboard navigation',
      model: 'claude-sonnet-4-6',
      ages: [9.5, 11.0, 14.2, 28.5, 51.0, 96.0, 140.0],
      scale: 0.9,
      taskState: 'idle',
    },
    {
      id: 'ag:demo-subagent-batch-tests',
      title: 'Parallelize Vitest integration test suite across 8 shards',
      model: 'gemini-3-flash',
      ages: [3.1, 18.0, 31.0, 74.0, 120.0, 210.0],
      scale: 1.1,
      taskState: 'idle',
    },
  ];

  // 2. OpenAI Codex Sessions
  const cxSessions = [
    {
      id: 'cx:demo-billing-webhook-idempotency',
      title: 'Add Stripe webhook idempotency ledger & retry backoff worker',
      model: 'gpt-6.2-sol',
      ages: [0.35, 0.65, 1.2, 2.6, 5.1, 9.8, 19.4],
      scale: 1.25,
      taskState: 'idle',
    },
    {
      id: 'cx:demo-kernel-simd-parser',
      title: 'Implement AVX2 / NEON JSONL streaming scanner benchmarks',
      model: 'gpt-6.2-astra',
      ages: [6.8, 7.5, 15.0, 27.0, 54.0, 108.0],
      scale: 0.95,
      taskState: 'idle',
    },
  ];

  // 3. Claude Code Sessions
  const ccSessions = [
    {
      id: 'cc:demo-k8s-helm-rollout',
      title: 'Zero-downtime blue/green Helm chart migration & canary probes',
      model: 'claude-sonnet-5',
      ages: [0.22, 0.95, 1.8, 4.0, 10.5, 21.5, 44.0, 88.0],
      scale: 1.2,
      taskState: 'running',
    },
    {
      id: 'cc:demo-graphql-dataloader',
      title: 'Eliminate N+1 GraphQL resolver queries with batched DataLoaders',
      model: 'claude-opus-4-6',
      ages: [13.0, 16.0, 33.0, 68.0, 152.0],
      scale: 0.8,
      taskState: 'idle',
    },
  ];

  // 4. Gemini CLI Sessions
  const gcSessions = [
    {
      id: 'gc:demo-release-changelog',
      title: 'Generate semantic release notes & migration guide from commits',
      model: 'gemini-3-flash',
      ages: [1.5, 4.8, 17.2, 42.0, 115.0],
      scale: 0.9,
      taskState: 'idle',
    },
  ];

  // 5. Grok CLI Sessions
  const gkSessions = [
    {
      id: 'gk:demo-websocket-fanout',
      title: 'Profile WebSocket pub/sub backpressure under 50k concurrent clients',
      model: 'grok-4.5',
      ages: [0.55, 2.4, 8.1, 20.5, 58.0, 130.0],
      scale: 1.0,
      taskState: 'idle',
    },
  ];

  function packAgentResult(defs, agentId, extra = {}) {
    const allEvents = [];
    const conversations = [];
    for (const def of defs) {
      const rawEvents = makeSessionEvents(agentId, def.id, def.model, def.ages, def.scale);
      const filtered = filterByCutoff(rawEvents);
      for (const e of filtered) allEvents.push(e);
      const lastTs = rawEvents[0]?.ts || now - HOUR;
      conversations.push({
        id: def.id,
        agent: agentId,
        title: def.title,
        events: filtered,
        taskState: def.taskState,
        lastUpdatedAt: lastTs,
        lastCompletedAt: def.taskState === 'running' ? 0 : lastTs,
      });
    }
    return {
      installed: true,
      events: allEvents,
      conversations,
      ...extra,
    };
  }

  const agRes = packAgentResult(agSessions, 'antigravity', {
    brainDirs: ['demo://~/.gemini/antigravity/brain'],
    brainFolderCount: agSessions.length,
    transcriptCount: agSessions.length,
    mcpRegistered: true,
    pluginDirExists: true,
  });

  const cxRes = packAgentResult(cxSessions, 'codex', {
    officialRateLimits: {
      updatedAt: new Date(now - 12 * 60_000).toISOString(),
      planType: 'pro',
      credits: { balance: 42.5 },
      primary: {
        window_minutes: 300,
        used_percent: 26,
        resets_at: Math.floor((now + 3.2 * HOUR) / 1000),
      },
      secondary: {
        window_minutes: 10080,
        used_percent: 38,
        resets_at: Math.floor((now + 4.4 * DAY) / 1000),
      },
    },
  });

  const ccRes = packAgentResult(ccSessions, 'claudeCode');
  const gcRes = packAgentResult(gcSessions, 'geminiCli', { binaryInstalled: true });
  const gkRes = packAgentResult(gkSessions, 'grok');

  const agyOfficial = {
    installed: true,
    path: 'demo://agy',
    state: 'live',
    fetchedAt: now,
    updatedAt: new Date(now - 35_000).toISOString(),
    error: null,
    data: {
      buckets: {
        gemini5h: {
          id: 'gemini-5h',
          remainingFraction: 0.78,
          resetTime: new Date(now + 3.6 * HOUR).toISOString(),
          description: 'Gemini 5-hour active quota (Demo)',
        },
        gemini7d: {
          id: 'gemini-weekly',
          remainingFraction: 0.64,
          resetTime: new Date(now + 4.8 * DAY).toISOString(),
          description: 'Gemini weekly quota (Demo)',
        },
        claude5h: {
          id: '3p-5h',
          remainingFraction: 0.54,
          resetTime: new Date(now + 2.4 * HOUR).toISOString(),
          description: 'Claude & 3P 5-hour quota (Demo)',
        },
        claude7d: {
          id: '3p-weekly',
          remainingFraction: 0.49,
          resetTime: new Date(now + 4.8 * DAY).toISOString(),
          description: 'Claude & 3P weekly quota (Demo)',
        },
      },
    },
  };

  const grokOfficial = {
    installed: true,
    path: 'demo://grok',
    state: 'live',
    fetchedAt: now,
    updatedAt: new Date(now - 50_000).toISOString(),
    error: null,
    data: {
      remainingPercent: 83,
      resetTime: new Date(now + 5.1 * DAY).toISOString(),
      planType: 'Grok Build Pro',
    },
  };

  return {
    agRes,
    cxRes,
    ccRes,
    gcRes,
    gkRes,
    agyOfficial,
    grokOfficial,
  };
}
