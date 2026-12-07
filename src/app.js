import { OrbitMcpAppClient } from './mcp-app-client.mjs';

const AUTO_REFRESH_MS = 30_000;

const RANGES = [
  { id: '5h', label: '5H' },
  { id: '24h', label: '24H' },
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: 'all', label: 'ALL' },
];

const THEMES = [
  { id: 'obsidian', label: 'Obsidian' },
  { id: 'carbon', label: 'Carbon' },
  { id: 'daylight', label: 'Daylight' },
];

const FALLBACK_CURRENCIES = {
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', rateFromUsd: 1.0, decimals: 2 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', rateFromUsd: 0.93, decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', rateFromUsd: 0.79, decimals: 2 },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', rateFromUsd: 1.39, decimals: 2 },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', rateFromUsd: 1.54, decimals: 2 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', rateFromUsd: 156.4, decimals: 0 },
  HKD: { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', rateFromUsd: 7.81, decimals: 2 },
  TWD: { code: 'TWD', symbol: 'NT$', name: 'New Taiwan Dollar', rateFromUsd: 32.6, decimals: 0 },
  CNY: { code: 'CNY', symbol: 'CN¥', name: 'Chinese Yuan', rateFromUsd: 7.22, decimals: 2 },
};

const urlParams = new URLSearchParams(window.location.search);
const httpToken = urlParams.get('token') || '';
const isStaticSnapshotMode = Boolean(window.__ORBIT_STATIC_SNAPSHOTS__);
const isHttpMode =
  !isStaticSnapshotMode &&
  (Boolean(httpToken) ||
    Boolean(window.__ORBIT_WEB_MODE__) ||
    window.location.protocol === 'http:' ||
    window.location.protocol === 'https:');

let currentRange = urlParams.get('range') || '24h';
let currentAgent = urlParams.get('agent') || 'all';
let demoOverride =
  urlParams.get('demo') === '1'
    ? true
    : urlParams.get('demo') === '0'
      ? false
      : window.__ORBIT_DEFAULT_DEMO__
        ? true
        : null;

let currentData = null;
let selectedCurrency = null;
let activeTheme = 'obsidian';
let chartMetric = 'tokens'; // 'tokens' | 'cost'
let modelSortBy = 'tokens'; // 'tokens' | 'calls' | 'cost' | 'cache'
let modelSearch = '';
let rateSearch = '';
let sessionTab = 'sessions'; // 'sessions' | 'tasks'
let isMiniMode = false;
let activeModal = null; // null | 'calibrate' | 'agents' | 'rates' | 'diag'
let isLoading = false;
let isSaving = false;
let toastTimer = null;
let refreshTimer = null;
let mcpClient = null;
let fetchSeq = 0;

// Helpers
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toLocaleString('en-US');
}

function getCurrencies(data) {
  return data?.costSummary?.currencies || FALLBACK_CURRENCIES;
}

function getActiveCurrency(data) {
  const map = getCurrencies(data);
  const code =
    selectedCurrency || data?.costSummary?.currency || data?.config?.currency || 'USD';
  return map[code] || map.USD || FALLBACK_CURRENCIES.USD;
}

function fmtMoney(usd, data, forceCode = null) {
  const map = getCurrencies(data);
  const info = forceCode
    ? map[forceCode] || FALLBACK_CURRENCIES[forceCode]
    : getActiveCurrency(data);
  const val = (Number(usd) || 0) * (info.rateFromUsd || 1);
  if (val <= 0) return `${info.symbol}0.00`;
  if (val < 0.01) return `${info.symbol}${val.toFixed(3)}`;
  const digits = info.decimals === 0 && val >= 10 ? 0 : info.decimals;
  return `${info.symbol}${val.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

function fmtDuration(ms) {
  if (ms === null || ms === undefined) return 'Full';
  const mins = Math.max(1, Math.ceil(ms / 60_000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

function fmtRelativeTime(iso) {
  if (!iso) return '--';
  const diffMs = Math.max(0, Date.now() - Date.parse(iso));
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function applyTheme(themeId) {
  activeTheme = THEMES.some((t) => t.id === themeId) ? themeId : 'obsidian';
  document.documentElement.setAttribute('data-theme', activeTheme);
}

function showToast(msg) {
  let el = document.getElementById('orbit-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'orbit-toast';
    el.className = 'orbit-toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
  }, 2200);
}

// Static snapshot filtering helper (for self-contained HTML artifact preview)
function resolveStaticSnapshot(range, agentFilter) {
  const snaps = window.__ORBIT_STATIC_SNAPSHOTS__;
  const base = structuredClone(snaps[range] || snaps['24h'] || Object.values(snaps)[0]);
  base.agentFilter = agentFilter;
  if (agentFilter && agentFilter !== 'all') {
    const matchesFilter = (agentId, modelId = '') => {
      if (agentFilter === 'ag-gemini') {
        return agentId === 'antigravity' && String(modelId).toLowerCase().includes('gemini');
      }
      if (agentFilter === 'ag-claude') {
        return agentId === 'antigravity' && !String(modelId).toLowerCase().includes('gemini');
      }
      return agentId === agentFilter;
    };
    base.models = base.models.filter((m) => matchesFilter(m.agent, m.id));
    base.topConversations = base.topConversations.filter((c) => {
      if (agentFilter === 'ag-gemini') {
        return c.agent === 'antigravity' && c.models.some((m) => m.toLowerCase().includes('gemini'));
      }
      if (agentFilter === 'ag-claude') {
        return c.agent === 'antigravity' && c.models.some((m) => !m.toLowerCase().includes('gemini'));
      }
      return c.agent === agentFilter;
    });
    base.totalCalls = base.models.reduce((s, m) => s + m.calls, 0);
    base.inputTokens = base.models.reduce((s, m) => s + m.inputTokens, 0);
    base.cacheReadTokens = base.models.reduce((s, m) => s + m.cacheReadTokens, 0);
    base.outputTokens = base.models.reduce((s, m) => s + m.outputTokens, 0);
    base.totalTokens = base.inputTokens + base.cacheReadTokens + base.outputTokens;
    const prompt = base.inputTokens + base.cacheReadTokens;
    base.cacheHitRate = prompt > 0 ? Math.round((base.cacheReadTokens / prompt) * 1000) / 10 : 0;
    const totUsd = base.models.reduce((s, m) => s + m.costUsd, 0);
    const savedUsd = base.models.reduce((s, m) => s + m.cacheSavedUsd, 0);
    base.costSummary.totalUsd = totUsd;
    base.costSummary.cacheSavedUsd = savedUsd;
    base.costSummary.savingsPct =
      totUsd + savedUsd > 0 ? Math.round((savedUsd / (totUsd + savedUsd)) * 1000) / 10 : 0;
    base.totalConversations = base.topConversations.length;
  }
  return base;
}

async function callBackend(action, payload = {}) {
  if (isStaticSnapshotMode) {
    if (action === 'settings') {
      if (payload.currency) selectedCurrency = payload.currency;
      if (payload.theme) applyTheme(payload.theme);
    }
    return resolveStaticSnapshot(
      payload.range || currentRange,
      payload.agent || payload.agentFilter || currentAgent
    );
  }

  if (isHttpMode) {
    const authParam = httpToken ? `token=${encodeURIComponent(httpToken)}` : '';
    if (action === 'stats') {
      const qs = new URLSearchParams({
        range: payload.range || currentRange,
        agent: payload.agent || currentAgent,
      });
      if (httpToken) qs.set('token', httpToken);
      if (payload.force) qs.set('force', '1');
      const effDemo = payload.demo !== undefined ? payload.demo : demoOverride;
      if (effDemo !== null && effDemo !== undefined) {
        qs.set('demo', effDemo ? '1' : '0');
      }
      const res = await fetch(`/api/stats?${qs.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    }

    const endpoints = {
      calibrate: '/api/calibrate',
      settings: '/api/settings',
      reset: '/api/reset',
      markRead: '/api/tasks/read',
    };
    const url = authParam ? `${endpoints[action]}?${authParam}` : endpoints[action];
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  }

  const toolMap = {
    stats: 'get_usage_data',
    calibrate: 'calibrate_quota',
    settings: 'save_quota_settings',
    reset: 'reset_quota_settings',
    markRead: 'mark_tasks_read',
  };
  const res = await mcpClient.callServerTool({
    name: toolMap[action],
    arguments: payload,
  });
  return res?.structuredContent || null;
}

function buildPoolCards(data) {
  if (!data) return [];
  const q = data.quotas || {};
  const pMap = Object.fromEntries((data.platformCosts || []).map((p) => [p.id, p]));
  const agG = q.antigravityGemini || {};
  const agC = q.antigravityClaude || {};
  const cx = q.codex || {};
  const cc = q.claudeCode || {};
  const gk = q.grok || {};

  const makeCard = ({
    id,
    name,
    color,
    pInfo,
    primaryWin,
    secondaryWin,
    primaryLabel = '5h Window',
    secondaryLabel = '7d Window',
    badgeType,
    badgeText,
    footLeft,
  }) => ({
    id,
    name,
    color,
    enabled: pInfo?.enabled !== false,
    installed: Boolean(pInfo?.installed),
    costUsd: pInfo?.costUsd || 0,
    cacheSavedUsd: pInfo?.cacheSavedUsd || 0,
    calls: pInfo?.calls || 0,
    totalTokens: pInfo?.totalTokens || 0,
    primaryPct: primaryWin ? Math.round(primaryWin.remainingPercent) : null,
    primaryReset: primaryWin ? fmtDuration(primaryWin.refreshInMs) : null,
    primaryStatus: primaryWin?.status || 'ok',
    primaryLabel,
    secondaryPct: secondaryWin ? Math.round(secondaryWin.remainingPercent) : null,
    secondaryReset: secondaryWin ? fmtDuration(secondaryWin.refreshInMs) : null,
    secondaryLabel,
    badgeType,
    badgeText,
    footLeft,
  });

  const g5 = agG.window5h;
  const g7 = agG.window7d;
  const c5 = agC.window5h;
  const c7 = agC.window7d;

  return [
    makeCard({
      id: 'ag-gemini',
      name: 'Antigravity · Gemini',
      color: '#38BDF8',
      pInfo: pMap['ag-gemini'],
      primaryWin: g5,
      secondaryWin: g7,
      badgeType: g5?.isOfficial ? 'live' : g5?.isCalibrated ? 'cal' : 'est',
      badgeText: g5?.isOfficial ? 'OFFICIAL LIVE' : g5?.isCalibrated ? 'CALIBRATED' : 'ESTIMATED',
      footLeft: `${pMap['ag-gemini']?.calls || 0} calls · ${fmtTokens(pMap['ag-gemini']?.totalTokens || 0)} tok`,
    }),
    makeCard({
      id: 'ag-claude',
      name: 'Antigravity · Claude/GPT',
      color: '#F59E0B',
      pInfo: pMap['ag-claude'],
      primaryWin: c5,
      secondaryWin: c7,
      badgeType: c5?.isOfficial ? 'live' : c5?.isCalibrated ? 'cal' : 'est',
      badgeText: c5?.isOfficial ? 'OFFICIAL LIVE' : c5?.isCalibrated ? 'CALIBRATED' : 'ESTIMATED',
      footLeft: `${pMap['ag-claude']?.calls || 0} calls · ${fmtTokens(pMap['ag-claude']?.totalTokens || 0)} tok`,
    }),
    makeCard({
      id: 'codex',
      name: 'OpenAI Codex',
      color: '#10B981',
      pInfo: pMap.codex,
      primaryWin: cx.primary,
      secondaryWin: cx.secondary,
      primaryLabel: cx.primary?.windowMinutes >= 1440 ? '7d Window' : '5h Window',
      secondaryLabel: '7d Window',
      badgeType: cx.hasOfficial ? 'live' : 'est',
      badgeText: cx.hasOfficial ? 'OFFICIAL LIVE' : 'LOCAL LOGS',
      footLeft: cx.planType
        ? `Plan: ${cx.planType.toUpperCase()} · ${pMap.codex?.calls || 0} calls`
        : `${pMap.codex?.calls || 0} calls · ${fmtTokens(pMap.codex?.totalTokens || 0)} tok`,
    }),
    makeCard({
      id: 'claudeCode',
      name: 'Claude Code',
      color: '#FB923C',
      pInfo: pMap.claudeCode,
      primaryWin: cc.window5h,
      secondaryWin: cc.window7d,
      badgeType: cc.window5h?.isCalibrated ? 'cal' : 'est',
      badgeText: cc.window5h?.isCalibrated ? 'CALIBRATED' : 'CYCLE EST.',
      footLeft: `${pMap.claudeCode?.calls || 0} calls · ${fmtTokens(pMap.claudeCode?.totalTokens || 0)} tok`,
    }),
    makeCard({
      id: 'geminiCli',
      name: 'Gemini CLI',
      color: '#2DD4BF',
      pInfo: pMap.geminiCli,
      primaryWin: null,
      secondaryWin: null,
      badgeType: 'est',
      badgeText: 'PAY-AS-YOU-GO / CLI',
      footLeft: `${pMap.geminiCli?.calls || 0} calls · ${fmtTokens(pMap.geminiCli?.totalTokens || 0)} tok`,
    }),
    makeCard({
      id: 'grok',
      name: 'Grok CLI',
      color: '#F43F5E',
      pInfo: pMap.grok,
      primaryWin: gk.hasOfficial
        ? {
            remainingPercent: gk.remainingPercent,
            refreshInMs: gk.refreshInMs,
            status: gk.status,
          }
        : null,
      secondaryWin: null,
      primaryLabel: 'Plan Quota',
      badgeType: gk.hasOfficial ? 'live' : 'est',
      badgeText: gk.hasOfficial ? 'OFFICIAL LIVE' : 'LOCAL LOGS',
      footLeft: `${pMap.grok?.calls || 0} calls · ${fmtTokens(pMap.grok?.totalTokens || 0)} tok`,
    }),
  ];
}

function meterColor(status, fallback) {
  if (status === 'danger') return 'hsl(348, 86%, 60%)';
  if (status === 'warning') return 'hsl(38, 92%, 54%)';
  return fallback || 'hsl(158, 74%, 46%)';
}

// Draw Timeline Bar Chart on HiDPI Canvas
function drawTimelineCanvas() {
  const canvas = document.getElementById('timeline-canvas');
  if (!canvas || !currentData) return;
  const buckets = currentData.timeline || [];
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(260, Math.floor(rect.width));
  const H = Math.max(170, Math.floor(rect.height));
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const styles = getComputedStyle(document.documentElement);
  const textMuted = styles.getPropertyValue('--text-muted').trim() || '#7b8498';
  const borderSubtle = styles.getPropertyValue('--border-subtle').trim() || 'rgba(255,255,255,0.08)';
  const accent =
    chartMetric === 'cost'
      ? styles.getPropertyValue('--accent-emerald').trim() || '#1eb87a'
      : styles.getPropertyValue('--accent-primary').trim() || '#38bdf8';

  if (buckets.length === 0) {
    ctx.fillStyle = textMuted;
    ctx.font = '12.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No token activity in this time range', W / 2, H / 2);
    return;
  }

  const curr = getActiveCurrency(currentData);
  const vals = buckets.map((b) =>
    chartMetric === 'cost' ? (b.costUsd || 0) * (curr.rateFromUsd || 1) : b.totalTokens || 0
  );
  const maxVal = Math.max(...vals, 0.0001);

  const padLeft = 52;
  const padRight = 12;
  const padTop = 14;
  const padBottom = 28;
  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;

  // Horizontal guide lines (3 steps)
  ctx.strokeStyle = borderSubtle;
  ctx.lineWidth = 1;
  ctx.fillStyle = textMuted;
  ctx.font = '11px JetBrains Mono, ui-monospace, monospace';
  ctx.textAlign = 'right';

  for (let i = 0; i <= 2; i++) {
    const frac = i / 2;
    const y = Math.round(padTop + plotH * (1 - frac)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(W - padRight, y);
    ctx.stroke();

    const v = maxVal * frac;
    let label = '';
    if (chartMetric === 'cost') {
      label =
        v === 0
          ? `${curr.symbol}0`
          : v < 1
            ? `${curr.symbol}${v.toFixed(2)}`
            : `${curr.symbol}${v >= 100 ? Math.round(v) : v.toFixed(1)}`;
    } else {
      label = fmtTokens(Math.round(v));
    }
    ctx.fillText(label, padLeft - 8, y + 3);
  }

  const slotW = plotW / buckets.length;
  const barW = Math.max(6, Math.min(34, slotW * 0.62));

  buckets.forEach((b, idx) => {
    const v = vals[idx];
    const h = Math.max(2, (v / maxVal) * plotH);
    const x = padLeft + idx * slotW + (slotW - barW) / 2;
    const y = padTop + plotH - h;

    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.86;
    const r = Math.min(4, barW / 2, h / 2);
    ctx.beginPath();
    ctx.roundRect(x, y, barW, h, [r, r, 0, 0]);
    ctx.fill();
    ctx.globalAlpha = 1;

    // X-axis label thinning
    const step = Math.max(1, Math.ceil(buckets.length / 6));
    if (idx % step === 0 || idx === buckets.length - 1) {
      ctx.fillStyle = textMuted;
      ctx.font = '10.5px JetBrains Mono, ui-monospace, monospace';
      ctx.textAlign = 'center';
      const shortLbl = b.label.length > 10 ? b.label.slice(5) : b.label;
      ctx.fillText(shortLbl, x + barW / 2, H - 8);
    }
  });
}

function renderMiniMode(data) {
  const pills = data.pills || [];
  const cs = data.costSummary || {};
  return `
    <div class="mini-container">
      <header class="topbar" style="margin-bottom:8px;padding-bottom:12px;">
        <div class="brand-group">
          <div class="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1">
              <circle cx="12" cy="12" r="3.2"/>
              <ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-28 12 12)"/>
            </svg>
          </div>
          <div class="brand-titles">
            <h1 class="brand-h1">Model Usage <span class="mono" style="font-size:12px;color:var(--text-muted)">MINI</span></h1>
            <div class="brand-sub mono">${fmtTokens(data.totalTokens)} tok · ${data.totalCalls || 0} calls · ${esc(fmtMoney(cs.totalUsd || 0, data))} (${esc(data.range.toUpperCase())})</div>
          </div>
        </div>
        <div class="controls-cluster">
          <button id="mini-refresh-btn" class="ctrl-btn" title="Force refresh">
            <span class="${isLoading ? 'spin' : ''}">↻</span>
          </button>
          <button id="exit-mini-btn" class="ctrl-btn active">Expand</button>
        </div>
      </header>

      ${
        pills.length === 0
          ? `<div class="empty-state">No active quota pools detected. Switch to full view or enable Demo Mode.</div>`
          : pills
              .map(
                (p) => `
          <div class="mini-pill-row">
            <div style="display:flex;align-items:center;gap:9px;min-width:0;">
              <span class="pool-swatch" style="background:${esc(p.color || '#38bdf8')}"></span>
              <div>
                <div style="font-weight:600;font-size:13px;">${esc(p.name)}</div>
                <div class="mono" style="font-size:11px;color:var(--text-muted);">
                  ${esc(p.primaryLabel)} reset: ${esc(fmtDuration(p.refreshInMs))}${
                    p.secondaryPct !== null ? ` · ${esc(p.secondaryLabel)}: ${p.secondaryPct}%` : ''
                  }
                </div>
              </div>
            </div>
            <div style="text-align:right;">
              <div class="mono" style="font-size:16px;font-weight:650;color:${meterColor(p.status, p.color)}">${p.pct}%</div>
              <span class="badge ${p.isOfficial ? 'badge-live' : 'badge-est'}">${p.isOfficial ? 'LIVE' : 'EST'}</span>
            </div>
          </div>
        `
              )
              .join('')
      }
    </div>
  `;
}

function renderModal(data) {
  if (!activeModal || !data) return '';
  const cfg = data.config || {};
  const pools = cfg.pools || {};
  const q = data.quotas || {};
  const diag = data.diagnostics || {};

  if (activeModal === 'calibrate') {
    const g5 = q.antigravityGemini?.window5h?.remainingPercent ?? '';
    const g7 = q.antigravityGemini?.window7d?.remainingPercent ?? '';
    const c5 = q.antigravityClaude?.window5h?.remainingPercent ?? '';
    const c7 = q.antigravityClaude?.window7d?.remainingPercent ?? '';
    const cc5 = q.claudeCode?.window5h?.remainingPercent ?? '';
    const cc7 = q.claudeCode?.window7d?.remainingPercent ?? '';

    return `
      <div class="drawer-backdrop" id="modal-backdrop">
        <div class="drawer-card" role="dialog" aria-labelledby="modal-title">
          <div class="drawer-head">
            <h2 id="modal-title">Calibrate Quota Pools</h2>
            <button class="ctrl-btn" id="close-modal-btn">Close ✕</button>
          </div>
          <p style="margin:0;font-size:12.5px;color:var(--text-secondary);">
            If you aren't signed in to <code class="mono">agy</code> CLI yet, enter your current remaining percentage from your IDE settings once. ORBIT anchors to that snapshot and infers your plan capacity automatically.
          </p>
          <div class="form-grid">
            <div class="field-box">
              <label for="cal-g5">Antigravity Gemini · 5h Remaining %</label>
              <input id="cal-g5" type="number" min="0" max="100" step="0.1" placeholder="${g5}" />
            </div>
            <div class="field-box">
              <label for="cal-g7">Antigravity Gemini · 7d Remaining %</label>
              <input id="cal-g7" type="number" min="0" max="100" step="0.1" placeholder="${g7}" />
            </div>
            <div class="field-box">
              <label for="cal-c5">Antigravity Claude/3P · 5h Remaining %</label>
              <input id="cal-c5" type="number" min="0" max="100" step="0.1" placeholder="${c5}" />
            </div>
            <div class="field-box">
              <label for="cal-c7">Antigravity Claude/3P · 7d Remaining %</label>
              <input id="cal-c7" type="number" min="0" max="100" step="0.1" placeholder="${c7}" />
            </div>
            <div class="field-box">
              <label for="cal-cc5">Claude Code CLI · 5h Remaining %</label>
              <input id="cal-cc5" type="number" min="0" max="100" step="0.1" placeholder="${cc5}" />
            </div>
            <div class="field-box">
              <label for="cal-cc7">Claude Code CLI · 7d Remaining %</label>
              <input id="cal-cc7" type="number" min="0" max="100" step="0.1" placeholder="${cc7}" />
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button class="ctrl-btn" id="clear-anchors-btn">Clear Calibration Anchors</button>
            <button class="primary-btn" id="save-calibrate-btn">${isSaving ? 'Saving…' : 'Apply Calibration'}</button>
          </div>
        </div>
      </div>
    `;
  }

  if (activeModal === 'agents') {
    const en = cfg.enabledAgents || {};
    const agentRows = [
      { id: 'antigravity', label: 'Antigravity 2.0 (Gemini & Claude/3P)' },
      { id: 'codex', label: 'OpenAI Codex CLI (~/.codex/sessions)' },
      { id: 'claudeCode', label: 'Claude Code CLI (~/.claude/projects)' },
      { id: 'geminiCli', label: 'Google Gemini CLI (~/.gemini/tmp)' },
      { id: 'grok', label: 'xAI Grok CLI (~/.grok/sessions)' },
    ];
    return `
      <div class="drawer-backdrop" id="modal-backdrop">
        <div class="drawer-card" role="dialog" aria-labelledby="modal-title">
          <div class="drawer-head">
            <h2 id="modal-title">Agents & Quota Engine Settings</h2>
            <button class="ctrl-btn" id="close-modal-btn">Close ✕</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${agentRows
              .map(
                (a) => `
              <label class="toggle-row" for="chk-agent-${a.id}">
                <span style="font-size:13px;font-weight:550;">${esc(a.label)}</span>
                <input id="chk-agent-${a.id}" data-agent-toggle="${a.id}" type="checkbox" ${en[a.id] !== false ? 'checked' : ''} />
              </label>
            `
              )
              .join('')}
          </div>

          <div class="form-grid">
            <div class="field-box">
              <label for="cfg-count-mode">Quota Unit Formula</label>
              <select id="cfg-count-mode">
                <option value="weighted" ${cfg.countMode === 'weighted' ? 'selected' : ''}>Weighted (1x In · 0.1x Cache · 5x Out)</option>
                <option value="non_cache" ${cfg.countMode === 'non_cache' ? 'selected' : ''}>Non-Cache Tokens (In + Out)</option>
                <option value="total" ${cfg.countMode === 'total' ? 'selected' : ''}>Raw Total Tokens</option>
              </select>
            </div>
            <div class="field-box">
              <label for="cfg-gem-5h">AG Gemini 5h Pool (M units)</label>
              <input id="cfg-gem-5h" type="number" step="0.1" value="${pools.antigravityGemini?.limit5hM ?? 10.4}" />
            </div>
            <div class="field-box">
              <label for="cfg-cld-5h">AG Claude 5h Pool (M units)</label>
              <input id="cfg-cld-5h" type="number" step="0.05" value="${pools.antigravityClaude?.limit5hM ?? 0.76}" />
            </div>
            <div class="field-box">
              <label for="cfg-cc-5h">Claude Code 5h Pool (M units)</label>
              <input id="cfg-cc-5h" type="number" step="0.1" value="${pools.claudeCode?.limit5hM ?? 1.5}" />
            </div>
          </div>

          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <button class="ctrl-btn" id="reset-defaults-btn">Restore Defaults</button>
            <button class="primary-btn" id="save-agents-btn">${isSaving ? 'Saving…' : 'Save Settings'}</button>
          </div>
        </div>
      </div>
    `;
  }

  if (activeModal === 'rates') {
    const rates = (data.catalogRates || []).filter((r) => {
      if (!rateSearch.trim()) return true;
      const qStr = rateSearch.toLowerCase();
      return (
        r.label.toLowerCase().includes(qStr) ||
        r.provider.toLowerCase().includes(qStr) ||
        r.id.toLowerCase().includes(qStr)
      );
    });
    return `
      <div class="drawer-backdrop" id="modal-backdrop">
        <div class="drawer-card" style="max-width:740px;" role="dialog" aria-labelledby="modal-title">
          <div class="drawer-head">
            <h2 id="modal-title">Public API Rate Schedule (USD / 1M Tokens)</h2>
            <button class="ctrl-btn" id="close-modal-btn">Close ✕</button>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span style="font-size:12px;color:var(--text-secondary);">
              Cache Savings = <code class="mono">(Uncached Input Equivalent) − (Actual Cache Write + Cache Read Cost)</code>
            </span>
            <input id="rate-search-input" class="search-input" type="search" placeholder="Filter models…" value="${esc(rateSearch)}" />
          </div>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Model Tier</th>
                  <th>Provider</th>
                  <th class="num">Fresh Input</th>
                  <th class="num">Cache Write</th>
                  <th class="num">Cache Read</th>
                  <th class="num">Output / Think</th>
                </tr>
              </thead>
              <tbody class="mono">
                ${rates
                  .map(
                    (r) => `
                  <tr>
                    <td style="font-family:inherit;font-weight:550;">${esc(r.label)}</td>
                    <td style="font-family:inherit;color:var(--text-secondary);">${esc(r.provider)}</td>
                    <td class="num">$${r.input.toFixed(2)}</td>
                    <td class="num">$${r.cacheWrite.toFixed(2)}</td>
                    <td class="num" style="color:var(--accent-emerald);">$${r.cacheRead < 0.1 ? r.cacheRead.toFixed(3) : r.cacheRead.toFixed(2)}</td>
                    <td class="num">$${r.output.toFixed(2)}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  if (activeModal === 'diag') {
    const rows = [
      ['Runtime Platform', `${diag.platform || 'unknown'} · Node ${diag.nodeVersion || ''}`],
      ['Node Binary', diag.nodeExecPath || '--'],
      ['Settings File', diag.settingsPath || '~/.gemini/config/orbit-model-usage-settings.json'],
      [
        'Official agy CLI',
        diag.agyCli?.installed
          ? `${diag.agyCli.state.toUpperCase()} (${diag.agyCli.path})`
          : 'Not detected (using local cycle estimator)',
      ],
      [
        'Official grok CLI',
        diag.grokCli?.installed
          ? `${diag.grokCli.state.toUpperCase()} (${diag.grokCli.path})`
          : 'Not detected',
      ],
      [
        'Antigravity Brain Logs',
        `${diag.transcriptCount || 0} transcripts across ${diag.brainFolderCount || 0} folders (${diag.antigravityEvents || 0} events)`,
      ],
      ['Brain Search Paths', (diag.brainDirs || []).join(', ') || 'None detected'],
      [
        'Antigravity Plugin Status',
        `Plugin Dir: ${diag.pluginDirExists ? 'Installed ✓' : 'Not installed'} · MCP Registered: ${diag.mcpRegistered ? 'Active ✓' : 'Pending'}`,
      ],
    ];
    return `
      <div class="drawer-backdrop" id="modal-backdrop">
        <div class="drawer-card" role="dialog" aria-labelledby="modal-title">
          <div class="drawer-head">
            <h2 id="modal-title">Environment & Telemetry Diagnostics</h2>
            <button class="ctrl-btn" id="close-modal-btn">Close ✕</button>
          </div>
          <div class="session-list">
            ${rows
              .map(
                ([k, v]) => `
              <div class="session-row">
                <div class="session-main">
                  <div style="font-size:11.5px;color:var(--text-muted);">${esc(k)}</div>
                  <div class="mono" style="font-size:12.5px;margin-top:2px;word-break:break-all;">${esc(v)}</div>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  return '';
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  if (!currentData) {
    root.innerHTML = `
      <div class="empty-state" style="padding:72px 20px;">
        <div class="mono" style="font-size:13px;color:var(--text-secondary);">Loading Model Usage…</div>
      </div>
    `;
    return;
  }

  if (isMiniMode) {
    root.innerHTML = renderMiniMode(currentData);
    bindEvents(root);
    return;
  }

  const data = currentData;
  const cs = data.costSummary || {};
  const currencies = getCurrencies(data);
  const activeCurr = getActiveCurrency(data);
  const cards = buildPoolCards(data);
  const isDemo = Boolean(data.demoMode);

  // Sort & filter models (usage/tokens first by default)
  const filteredModels = (data.models || [])
    .filter((m) => {
      if (!modelSearch.trim()) return true;
      const qStr = modelSearch.toLowerCase();
      return (
        m.name.toLowerCase().includes(qStr) ||
        m.agentName.toLowerCase().includes(qStr) ||
        m.id.toLowerCase().includes(qStr)
      );
    })
    .sort((a, b) => {
      if (modelSortBy === 'cost') return b.costUsd - a.costUsd || b.totalTokens - a.totalTokens;
      if (modelSortBy === 'calls') return b.calls - a.calls || b.totalTokens - a.totalTokens;
      if (modelSortBy === 'cache') return b.cacheHitPct - a.cacheHitPct;
      return b.totalTokens - a.totalTokens || b.calls - a.calls;
    });

  const activePlatforms = (data.platformCosts || []).filter((p) => p.totalTokens > 0 || p.calls > 0);
  const tasksObj = data.tasks || { items: [], runningCount: 0, unreadCount: 0 };

  root.innerHTML = `
    <header class="topbar">
      <div class="brand-group">
        <div class="brand-mark" aria-hidden="true">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="12" width="4" height="9" rx="1"/>
            <rect x="10" y="7" width="4" height="14" rx="1"/>
            <rect x="17" y="3" width="4" height="18" rx="1"/>
          </svg>
        </div>
        <div class="brand-titles">
          <h1 class="brand-h1">Model Usage</h1>
          <div class="brand-sub">
            <span><span class="status-dot ${isDemo ? 'demo' : ''}"></span> ${
              isDemo ? 'Sample Preview' : 'Local Logs & Official CLI Sync'
            }</span>
            <span>·</span>
            <span class="mono">Updated ${esc(fmtRelativeTime(data.generatedAt))}</span>
          </div>
        </div>
      </div>

      <div class="controls-cluster">
        <nav class="seg-group" aria-label="Time Range">
          ${RANGES.map(
            (r) => `
            <button id="range-${r.id}" data-range="${r.id}" class="seg-btn mono ${
              data.range === r.id ? 'active' : ''
            }">${r.label}</button>
          `
          ).join('')}
        </nav>

        <select id="currency-select" class="ctrl-select mono" aria-label="Display Currency">
          ${Object.values(currencies)
            .map(
              (c) => `
            <option value="${c.code}" ${activeCurr.code === c.code ? 'selected' : ''}>${c.code} (${c.symbol})</option>
          `
            )
            .join('')}
        </select>

        <select id="theme-select" class="ctrl-select" aria-label="Color Theme">
          ${THEMES.map(
            (t) => `
            <option value="${t.id}" ${activeTheme === t.id ? 'selected' : ''}>${t.label}</option>
          `
          ).join('')}
        </select>

        ${
          !isStaticSnapshotMode
            ? `
          <button id="demo-toggle-btn" class="ctrl-btn ${isDemo ? 'demo-active' : ''}" title="Toggle sample multi-agent telemetry">
            ${isDemo ? '● Demo On' : 'Demo Data'}
          </button>
        `
            : ''
        }

        <button id="open-calibrate-btn" class="ctrl-btn">Calibrate</button>
        <button id="open-agents-btn" class="ctrl-btn">Agents</button>
        <button id="open-rates-btn" class="ctrl-btn">Rates</button>
        <button id="open-diag-btn" class="ctrl-btn">Diag</button>
        <button id="mini-mode-btn" class="ctrl-btn" title="Compact view for IDE side pane">Mini</button>
        <button id="refresh-btn" class="ctrl-btn" title="Force sync live quotas">
          <span class="${isLoading ? 'spin' : ''}">↻</span> Sync
        </button>
      </div>
    </header>

    <main>
      <!-- 1. Agent Quota Pools First -->
      <section aria-label="Agent Quota Pools">
        <div class="section-head">
          <h2 class="section-title">
            Agent Quotas & Active Usage
            <span style="font-weight:400;text-transform:none;letter-spacing:0;color:var(--text-muted);">
              — click any card to filter
            </span>
          </h2>
          ${
            data.agentFilter !== 'all'
              ? `<button id="clear-filter-btn" class="filter-pill-clear">Filter: ${esc(
                  data.agentFilter
                )} ✕</button>`
              : ''
          }
        </div>

        <div class="pool-grid">
          ${cards
            .map((c) => {
              const isSelected = data.agentFilter === c.id;
              const badgeCls =
                c.badgeType === 'live'
                  ? 'badge-live'
                  : c.badgeType === 'cal'
                    ? 'badge-cal'
                    : 'badge-est';
              return `
                <article
                  id="pool-card-${c.id}"
                  data-pool-id="${c.id}"
                  class="pool-card ${isSelected ? 'selected' : ''} ${!c.enabled ? 'inactive' : ''}"
                >
                  <div class="pool-top">
                    <div class="pool-id-row">
                      <span class="pool-swatch" style="background:${esc(c.color)}"></span>
                      <span class="pool-name">${esc(c.name)}</span>
                    </div>
                    <span class="pool-cost-tag mono">${fmtTokens(c.totalTokens)}</span>
                  </div>

                  <div class="quota-meters">
                    ${
                      c.primaryPct !== null
                        ? `
                      <div class="meter-row">
                        <div class="meter-labels mono">
                          <span>${esc(c.primaryLabel)} · <strong>${c.primaryPct}%</strong> left</span>
                          <span>↻ ${esc(c.primaryReset)}</span>
                        </div>
                        <div class="meter-track">
                          <div class="meter-fill" style="width:${c.primaryPct}%;background:${meterColor(
                            c.primaryStatus,
                            c.color
                          )}"></div>
                        </div>
                      </div>
                    `
                        : `
                      <div class="meter-row">
                        <div class="meter-labels mono">
                          <span>CLI Session Usage</span>
                          <span>${c.calls} calls</span>
                        </div>
                        <div class="meter-track">
                          <div class="meter-fill" style="width:${c.calls > 0 ? 100 : 0}%;background:${esc(
                            c.color
                          )};opacity:0.45;"></div>
                        </div>
                      </div>
                    `
                    }

                    ${
                      c.secondaryPct !== null
                        ? `
                      <div class="meter-row">
                        <div class="meter-labels mono" style="font-size:11px;color:var(--text-muted);">
                          <span>${esc(c.secondaryLabel)}: ${c.secondaryPct}% left</span>
                          <span>↻ ${esc(c.secondaryReset)}</span>
                        </div>
                      </div>
                    `
                        : ''
                    }
                  </div>

                  <div class="pool-foot">
                    <span class="mono">${c.calls} calls · ${esc(fmtMoney(c.costUsd, data))}</span>
                    <span class="badge ${badgeCls} mono">${esc(c.badgeText)}</span>
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>
      </section>

      <!-- 2. Usage-First KPI Strip (Tokens -> Calls -> Cache -> Est. Cost) -->
      <section class="kpi-grid" aria-label="Usage Summary Metrics">
        <div class="kpi-card">
          <div class="kpi-label">
            <span>Total Token Volume</span>
            <span class="badge badge-est mono">${esc(data.range.toUpperCase())}</span>
          </div>
          <div class="kpi-value mono">${esc(fmtTokens(data.totalTokens || 0))}</div>
          <div class="kpi-sub mono">
            <span>In ${fmtTokens(data.inputTokens)}</span> ·
            <span>Cache ${fmtTokens(data.cacheReadTokens)}</span> ·
            <span>Out ${fmtTokens(data.outputTokens)}</span>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-label">
            <span>Agent Calls & Sessions</span>
            ${
              tasksObj.runningCount > 0
                ? `<span class="badge badge-live mono">▶ ${tasksObj.runningCount} active</span>`
                : `<span class="badge badge-est mono">Idle</span>`
            }
          </div>
          <div class="kpi-value mono">${(data.totalCalls || 0).toLocaleString('en-US')}</div>
          <div class="kpi-sub mono">
            <span>Across ${data.totalConversations || 0} sessions</span>
            ${tasksObj.unreadCount > 0 ? ` · <span style="color:var(--accent-amber);">● ${tasksObj.unreadCount} unread</span>` : ''}
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-label">
            <span>Prompt Cache Hit Rate</span>
            <span class="badge badge-live mono">${cs.savingsPct || 0}% saved</span>
          </div>
          <div class="kpi-value mono" style="color:var(--accent-emerald);">${data.cacheHitRate || 0}%</div>
          <div class="kpi-sub mono">
            <span>Cache read ${fmtTokens(data.cacheReadTokens)} · saved ${esc(fmtMoney(cs.cacheSavedUsd || 0, data))}</span>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-label">
            <span>Equivalent API Cost</span>
            <span class="badge badge-cal mono">${esc(activeCurr.code)}</span>
          </div>
          <div class="kpi-value mono">${esc(fmtMoney(cs.totalUsd || 0, data))}</div>
          <div class="kpi-sub mono">
            ${
              activeCurr.code !== 'USD'
                ? `<span>${esc(fmtMoney(cs.totalUsd || 0, data, 'USD'))} USD</span> · `
                : ''
            }
            <span>Out: ${esc(fmtMoney(cs.outputUsd || 0, data))}</span>
          </div>
        </div>
      </section>

      <!-- 3. Analytics Row: Usage Timeline (Tokens default) + Platform Token Share -->
      <section class="analytics-row" aria-label="Usage Timeline and Platform Distribution">
        <div class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Usage Timeline</h3>
              <div class="panel-subtitle">Hourly / daily distribution (${esc(
                data.agentFilter === 'all' ? 'All enabled agents' : data.agentFilter
              )})</div>
            </div>
            <div class="seg-group">
              <button id="metric-tokens-btn" class="seg-btn ${chartMetric === 'tokens' ? 'active' : ''}">Tokens</button>
              <button id="metric-cost-btn" class="seg-btn ${chartMetric === 'cost' ? 'active' : ''}">Cost (${esc(
                activeCurr.symbol
              )})</button>
            </div>
          </div>
          <div class="chart-wrap">
            <canvas id="timeline-canvas"></canvas>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Platform Usage Share</h3>
              <div class="panel-subtitle">Token share across active agents</div>
            </div>
          </div>

          <div class="stacked-bar">
            ${
              activePlatforms.length === 0
                ? `<div class="stacked-seg" style="width:100%;background:var(--bg-surface-3)"></div>`
                : activePlatforms
                    .map(
                      (p) => `
                  <div class="stacked-seg" title="${esc(p.name)}: ${p.tokenSharePct ?? p.sharePct}%" style="width:${Math.max(
                    2,
                    p.tokenSharePct ?? p.sharePct
                  )}%;background:${esc(p.color)}"></div>
                `
                    )
                    .join('')
            }
          </div>

          <div class="share-list">
            ${(data.platformCosts || [])
              .map(
                (p) => `
              <div class="share-item" data-pool-id="${p.id}">
                <div class="share-left">
                  <span class="pool-swatch" style="background:${esc(p.color)}"></span>
                  <span style="font-weight:550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(
                    p.name
                  )}</span>
                </div>
                <div class="share-right mono">
                  <span style="font-weight:600;">${fmtTokens(p.totalTokens)}</span>
                  <span style="color:var(--text-muted);font-size:11.5px;min-width:44px;text-align:right;">${p.tokenSharePct ?? p.sharePct}%</span>
                  <span style="color:var(--text-muted);font-size:11.5px;min-width:56px;text-align:right;">${esc(
                    fmtMoney(p.costUsd, data)
                  )}</span>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </section>

      <!-- 4. Bottom Row: Model Usage Breakdown (Tokens first) + Top Sessions / Tasks -->
      <section class="bottom-row" aria-label="Model Breakdown and Recent Sessions">
        <div class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">Model Usage Breakdown</h3>
              <div class="panel-subtitle">${filteredModels.length} active models</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <input
                id="model-search-input"
                class="search-input"
                type="search"
                placeholder="Search model or agent…"
                value="${esc(modelSearch)}"
              />
              <div class="seg-group">
                <button data-sort="tokens" class="seg-btn sort-btn ${modelSortBy === 'tokens' ? 'active' : ''}">Tokens</button>
                <button data-sort="calls" class="seg-btn sort-btn ${modelSortBy === 'calls' ? 'active' : ''}">Calls</button>
                <button data-sort="cost" class="seg-btn sort-btn ${modelSortBy === 'cost' ? 'active' : ''}">Cost</button>
              </div>
            </div>
          </div>

          ${
            filteredModels.length === 0
              ? `
            <div class="empty-state">
              No model usage events recorded in this window.${
                !isDemo && !isStaticSnapshotMode
                  ? ' Click <strong>Demo Data</strong> in the top bar to preview.'
                  : ''
              }
            </div>
          `
              : `
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Model</th>
                    <th class="num">Tokens</th>
                    <th class="num">Calls</th>
                    <th class="num">Cache Hit</th>
                    <th class="num">Est. Cost</th>
                    <th class="num">Cache Saved</th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredModels
                    .map(
                      (m) => `
                    <tr>
                      <td>
                        <div class="model-cell-title">
                          <span class="pool-swatch" style="background:${esc(m.agentColor || '#38bdf8')}"></span>
                          <span>${esc(m.name)}</span>
                        </div>
                        <div class="model-cell-sub mono">
                          ${esc(m.agentName)} · In ${fmtTokens(m.inputTokens)} · Out ${fmtTokens(m.outputTokens)}
                        </div>
                      </td>
                      <td class="num mono" style="font-weight:650;">
                        ${fmtTokens(m.totalTokens)}
                        <div style="font-size:10.5px;font-weight:400;color:var(--text-muted);">${m.tokenSharePct ?? m.costSharePct}%</div>
                      </td>
                      <td class="num mono">${m.calls}</td>
                      <td class="num mono">${m.cacheHitPct}%</td>
                      <td class="num mono">${esc(fmtMoney(m.costUsd, data))}</td>
                      <td class="num mono" style="color:var(--accent-emerald);">${esc(
                        fmtMoney(m.cacheSavedUsd, data)
                      )}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `
          }
        </div>

        <div class="panel">
          <div class="panel-header">
            <div class="seg-group">
              <button id="tab-sessions-btn" class="seg-btn ${sessionTab === 'sessions' ? 'active' : ''}">
                Top Sessions (${(data.topConversations || []).length})
              </button>
              <button id="tab-tasks-btn" class="seg-btn ${sessionTab === 'tasks' ? 'active' : ''}">
                Live Tasks (${tasksObj.items?.length || 0})
              </button>
            </div>
            ${
              sessionTab === 'tasks' && tasksObj.unreadCount > 0
                ? `<button id="mark-all-read-btn" class="ctrl-btn" style="height:26px;font-size:11px;">Mark all read</button>`
                : ''
            }
          </div>

          ${
            sessionTab === 'sessions'
              ? (data.topConversations || []).length === 0
                ? `<div class="empty-state">No conversations recorded in this time window.</div>`
                : `
                <div class="session-list">
                  ${(data.topConversations || [])
                    .slice(0, 9)
                    .map(
                      (c) => `
                    <div class="session-row">
                      <div class="session-main">
                        <div class="session-title">
                          <span class="pool-swatch" style="background:${esc(c.agentColor || '#38bdf8')}"></span>
                          <span title="${esc(c.title)}">${esc(c.title)}</span>
                        </div>
                        <div class="session-meta mono">
                          <span>${esc(c.agentName)}</span> ·
                          <span>${c.calls} calls</span> ·
                          <span>${esc(fmtRelativeTime(c.lastActiveAt))}</span>
                        </div>
                      </div>
                      <div class="session-cost mono">
                        <div style="font-weight:650;font-size:13px;">${fmtTokens(c.totalTokens)} tok</div>
                        <div style="font-size:10.5px;color:var(--text-muted);">${esc(
                          fmtMoney(c.costUsd, data)
                        )}</div>
                      </div>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              `
              : (tasksObj.items || []).length === 0
                ? `<div class="empty-state">No active or recent agent tasks in the last 24h.</div>`
                : `
                <div class="session-list">
                  ${(tasksObj.items || [])
                    .map(
                      (t) => `
                    <div class="session-row">
                      <div class="session-main">
                        <div class="session-title">
                          <span class="badge ${
                            t.isRunning ? 'badge-live' : t.isUnread ? 'badge-warn' : 'badge-est'
                          } mono">
                            ${t.isRunning ? '▶ RUNNING' : t.isUnread ? '● UNREAD' : '✓ DONE'}
                          </span>
                          <span title="${esc(t.title)}">${esc(t.title)}</span>
                        </div>
                        <div class="session-meta mono">
                          <span>${esc(t.agentName)}</span> ·
                          <span>${esc(fmtRelativeTime(t.updatedAt))}</span>
                        </div>
                      </div>
                      ${
                        t.isUnread
                          ? `<button class="ctrl-btn mark-task-btn" data-task-id="${esc(
                              t.id
                            )}" style="height:26px;font-size:11px;">Read</button>`
                          : ''
                      }
                    </div>
                  `
                    )
                    .join('')}
                </div>
              `
          }
        </div>
      </section>
    </main>

    <footer class="footbar">
      <div>
        <strong>Model Usage v${esc(data.version || '1.0.0')}</strong> · Antigravity 2.0, Codex, Claude Code, Gemini CLI & Grok
      </div>
      <div class="mono">
        Menu Bar: ${esc(data.menuBarText || 'Model Usage')}
      </div>
    </footer>

    ${renderModal(data)}
  `;

  bindEvents(root);
  requestAnimationFrame(drawTimelineCanvas);
}

function bindEvents(root) {
  // Mini mode handlers
  const exitMini = document.getElementById('exit-mini-btn');
  if (exitMini) {
    exitMini.addEventListener('click', () => {
      isMiniMode = false;
      render();
    });
  }
  const miniRef = document.getElementById('mini-refresh-btn');
  if (miniRef) {
    miniRef.addEventListener('click', () => refreshStats(true));
  }

  // Range buttons
  root.querySelectorAll('[data-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextRange = btn.getAttribute('data-range');
      if (nextRange && nextRange !== currentRange) {
        currentRange = nextRange;
        refreshStats(false);
      }
    });
  });

  // Currency selector
  const currSel = document.getElementById('currency-select');
  if (currSel) {
    currSel.addEventListener('change', async (e) => {
      selectedCurrency = e.target.value;
      render();
      try {
        const next = await callBackend('settings', {
          currency: selectedCurrency,
          range: currentRange,
          agentFilter: currentAgent,
        });
        if (next) currentData = next;
        showToast(`Currency switched to ${selectedCurrency}`);
      } catch {
        // Keep client-side currency preview even if read-only
      }
      render();
    });
  }

  // Theme selector
  const themeSel = document.getElementById('theme-select');
  if (themeSel) {
    themeSel.addEventListener('change', async (e) => {
      applyTheme(e.target.value);
      render();
      try {
        await callBackend('settings', {
          theme: activeTheme,
          range: currentRange,
          agentFilter: currentAgent,
        });
      } catch {
        // Non-fatal
      }
    });
  }

  // Demo toggle
  const demoBtn = document.getElementById('demo-toggle-btn');
  if (demoBtn) {
    demoBtn.addEventListener('click', async () => {
      const nextDemo = !currentData?.demoMode;
      demoOverride = nextDemo;
      try {
        const next = await callBackend('settings', {
          demoMode: nextDemo,
          range: currentRange,
          agentFilter: currentAgent,
        });
        if (next) currentData = next;
      } catch {
        // Fallback to query param fetch
      }
      await refreshStats(false);
      showToast(nextDemo ? 'Sample Telemetry Mode enabled' : 'Switched to live local logs');
    });
  }

  // Top bar utility buttons
  const bindClick = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  };

  bindClick('open-calibrate-btn', () => {
    activeModal = 'calibrate';
    render();
  });
  bindClick('open-agents-btn', () => {
    activeModal = 'agents';
    render();
  });
  bindClick('open-rates-btn', () => {
    activeModal = 'rates';
    render();
  });
  bindClick('open-diag-btn', () => {
    activeModal = 'diag';
    render();
  });
  bindClick('mini-mode-btn', () => {
    isMiniMode = true;
    render();
  });
  bindClick('refresh-btn', () => refreshStats(true));
  bindClick('clear-filter-btn', () => {
    currentAgent = 'all';
    refreshStats(false);
  });

  // Pool card & share item bilateral filtering
  root.querySelectorAll('[data-pool-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const pid = el.getAttribute('data-pool-id');
      if (!pid) return;
      currentAgent = currentAgent === pid ? 'all' : pid;
      refreshStats(false);
    });
  });

  // Chart metric toggle
  bindClick('metric-cost-btn', () => {
    chartMetric = 'cost';
    render();
  });
  bindClick('metric-tokens-btn', () => {
    chartMetric = 'tokens';
    render();
  });

  // Model search & sort
  const searchIn = document.getElementById('model-search-input');
  if (searchIn) {
    searchIn.addEventListener('input', (e) => {
      modelSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const restored = document.getElementById('model-search-input');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(pos, pos);
      }
    });
  }

  root.querySelectorAll('.sort-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      modelSortBy = btn.getAttribute('data-sort') || 'cost';
      render();
    });
  });

  // Sessions vs Tasks tabs
  bindClick('tab-sessions-btn', () => {
    sessionTab = 'sessions';
    render();
  });
  bindClick('tab-tasks-btn', () => {
    sessionTab = 'tasks';
    render();
  });

  bindClick('mark-all-read-btn', async () => {
    const next = await callBackend('markRead', {
      all: true,
      range: currentRange,
      agentFilter: currentAgent,
    });
    if (next) currentData = next;
    showToast('All tasks marked as read');
    render();
  });

  root.querySelectorAll('.mark-task-btn').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const taskId = btn.getAttribute('data-task-id');
      const next = await callBackend('markRead', {
        taskId,
        range: currentRange,
        agentFilter: currentAgent,
      });
      if (next) currentData = next;
      render();
    });
  });

  // Modal controls
  bindClick('close-modal-btn', () => {
    activeModal = null;
    render();
  });

  const backdrop = document.getElementById('modal-backdrop');
  if (backdrop) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        activeModal = null;
        render();
      }
    });
  }

  const rateIn = document.getElementById('rate-search-input');
  if (rateIn) {
    rateIn.addEventListener('input', (e) => {
      rateSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const restored = document.getElementById('rate-search-input');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(pos, pos);
      }
    });
  }

  bindClick('save-calibrate-btn', async () => {
    if (isSaving) return;
    isSaving = true;
    render();
    try {
      const val = (id) => document.getElementById(id)?.value?.trim();
      const next = await callBackend('calibrate', {
        gemini5hPct: val('cal-g5'),
        gemini7dPct: val('cal-g7'),
        claude5hPct: val('cal-c5'),
        claude7dPct: val('cal-c7'),
        claudeCode5hPct: val('cal-cc5'),
        claudeCode7dPct: val('cal-cc7'),
        range: currentRange,
        agentFilter: currentAgent,
      });
      if (next) currentData = next;
      activeModal = null;
      showToast('Quota calibration saved');
    } catch (err) {
      showToast(`Calibration error: ${err.message}`);
    } finally {
      isSaving = false;
      render();
    }
  });

  bindClick('clear-anchors-btn', async () => {
    const next = await callBackend('settings', {
      clearAnchors: true,
      range: currentRange,
      agentFilter: currentAgent,
    });
    if (next) currentData = next;
    activeModal = null;
    showToast('Calibration anchors cleared');
    render();
  });

  bindClick('save-agents-btn', async () => {
    if (isSaving) return;
    isSaving = true;
    render();
    try {
      const enabledAgents = {};
      root.querySelectorAll('[data-agent-toggle]').forEach((chk) => {
        enabledAgents[chk.getAttribute('data-agent-toggle')] = chk.checked;
      });
      const countMode = document.getElementById('cfg-count-mode')?.value || 'weighted';
      const gemini5hM = Number(document.getElementById('cfg-gem-5h')?.value) || 10.4;
      const claude5hM = Number(document.getElementById('cfg-cld-5h')?.value) || 0.76;
      const claudeCode5hM = Number(document.getElementById('cfg-cc-5h')?.value) || 1.5;

      const next = await callBackend('settings', {
        enabledAgents,
        countMode,
        gemini5hM,
        claude5hM,
        claudeCode5hM,
        range: currentRange,
        agentFilter: currentAgent,
      });
      if (next) currentData = next;
      activeModal = null;
      showToast('Agent & pool settings saved');
    } catch (err) {
      showToast(`Save failed: ${err.message}`);
    } finally {
      isSaving = false;
      render();
    }
  });

  bindClick('reset-defaults-btn', async () => {
    const next = await callBackend('reset', {
      range: currentRange,
      agentFilter: currentAgent,
    });
    if (next) {
      currentData = next;
      selectedCurrency = next.config?.currency || 'USD';
      applyTheme(next.config?.theme || 'obsidian');
    }
    activeModal = null;
    showToast('Restored default settings');
    render();
  });
}

window.addEventListener('resize', () => {
  if (currentData && !isMiniMode) requestAnimationFrame(drawTimelineCanvas);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && activeModal) {
    activeModal = null;
    render();
  }
});

async function refreshStats(force = false) {
  const seq = ++fetchSeq;
  isLoading = true;
  render();
  try {
    const next = await callBackend('stats', {
      range: currentRange,
      agent: currentAgent,
      force,
      demo: demoOverride,
    });
    if (seq !== fetchSeq) return;
    if (next) {
      currentData = next;
      currentRange = next.range || currentRange;
      currentAgent = next.agentFilter || currentAgent;
      if (!selectedCurrency && next.config?.currency) {
        selectedCurrency = next.config.currency;
      }
      if (next.config?.theme && next.config.theme !== activeTheme) {
        applyTheme(next.config.theme);
      }
    }
  } catch (err) {
    console.error('[ORBIT] telemetry refresh error:', err);
  } finally {
    if (seq === fetchSeq) {
      isLoading = false;
      render();
    }
  }
}

function startAutoRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  if (isStaticSnapshotMode) return;
  refreshTimer = setInterval(() => {
    if (!activeModal) refreshStats(false);
  }, AUTO_REFRESH_MS);
}

window.__dashRefresh = refreshStats;

// Bootstrap
applyTheme('obsidian');
render();

if (isStaticSnapshotMode || isHttpMode) {
  await refreshStats(false);
  startAutoRefresh();
} else {
  mcpClient = new OrbitMcpAppClient({ name: 'Orbit Usage', version: '1.0.0' });
  mcpClient.ontoolinput = ({ arguments: args }) => {
    if (args?.range) currentRange = args.range;
    if (args?.agent) currentAgent = args.agent;
    render();
  };
  mcpClient.ontoolresult = (result) => {
    if (result?.structuredContent) {
      currentData = result.structuredContent;
      currentRange = result.structuredContent.range || currentRange;
      currentAgent = result.structuredContent.agentFilter || currentAgent;
      if (currentData.config?.theme) applyTheme(currentData.config.theme);
    }
    render();
  };
  mcpClient.onhostcontextchanged = (ctx) => {
    if (ctx?.theme === 'light') applyTheme('daylight');
    else if (ctx?.theme === 'dark' && activeTheme === 'daylight') applyTheme('obsidian');
  };
  await mcpClient.connect();
  if (!currentData) {
    await refreshStats(false);
  }
  startAutoRefresh();
}
