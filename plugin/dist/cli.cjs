#!/usr/bin/env node
// Auto-generated zero-dependency bundle — ORBIT v1.0.0
'use strict';
const __modules = {
  "./pricing.mjs": function(module, exports, __require) {
/**
 * ORBIT // Model Pricing & Multi-Currency Cost Engine
 * ------------------------------------------------------------------
 * Translates raw token telemetry (Fresh Input, Cache Write, Cache Read,
 * Output & Reasoning) into equivalent public API dollar costs, prompt-cache
 * savings, and localized currency values.
 */
const DEFAULT_CURRENCY = 'USD';
const CURRENCIES = {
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
const VALID_CURRENCY_CODES = Object.keys(CURRENCIES);

/**
 * Reference public API pricing rules (USD per 1M tokens).
 * Ordered from most specific to general family fallbacks.
 */
const MODEL_PRICING_RULES = [
  // --- Google Gemini 4 Family ---
  {
    id: 'gemini-4-carbon',
    provider: 'Google',
    label: 'Gemini 4 Carbon / Argon',
    match: (m) => m.includes('gemini-4') && (m.includes('carbon') || m.includes('argon')),
    input: 4.0,
    cacheRead: 0.2,
    output: 20.0,
  },
  {
    id: 'gemini-4-neon',
    provider: 'Google',
    label: 'Gemini 4 Neon',
    match: (m) => m.includes('gemini-4') && m.includes('neon'),
    input: 3.0,
    cacheRead: 0.15,
    output: 15.0,
  },
  {
    id: 'gemini-4-hydrogen',
    provider: 'Google',
    label: 'Gemini 4 Hydrogen',
    match: (m) => m.includes('gemini-4') && m.includes('hydrogen'),
    input: 1.5,
    cacheRead: 0.075,
    output: 7.5,
  },

  // --- Google Gemini 3 / 2.5 Family ---
  {
    id: 'gemini-3-flash',
    provider: 'Google',
    label: 'Gemini 3.x Flash',
    match: (m) => /gemini-3(\.\d+)?/.test(m) && m.includes('flash'),
    input: 0.75,
    cacheRead: 0.075,
    output: 3.75,
  },
  {
    id: 'gemini-3-pro',
    provider: 'Google',
    label: 'Gemini 3.x Pro',
    match: (m) => /gemini-3(\.\d+)?/.test(m),
    input: 2.0,
    cacheRead: 0.2,
    output: 12.0,
  },
  {
    id: 'gemini-2.5-flash',
    provider: 'Google',
    label: 'Gemini 2.5 / 2.0 Flash',
    match: (m) => m.includes('gemini') && (m.includes('flash') || m.includes('lite')),
    input: 0.3,
    cacheRead: 0.03,
    output: 2.5,
  },
  {
    id: 'gemini-2.5-pro',
    provider: 'Google',
    label: 'Gemini 2.5 Pro',
    match: (m) => m.includes('gemini-2.5') || (m.includes('gemini') && m.includes('pro')),
    input: 1.25,
    cacheRead: 0.125,
    output: 10.0,
  },

  // --- Anthropic Claude 5.x / 4.x Family ---
  {
    id: 'claude-opus-5',
    provider: 'Anthropic',
    label: 'Claude Opus 5.x',
    match: (m) => m.includes('claude') && m.includes('opus') && /opus[-_\s]?5/.test(m),
    input: 4.0,
    cacheRead: 0.2,
    output: 20.0,
  },
  {
    id: 'claude-sonnet-5',
    provider: 'Anthropic',
    label: 'Claude Sonnet 5.x',
    match: (m) => m.includes('claude') && m.includes('sonnet') && /sonnet[-_\s]?5/.test(m),
    input: 2.0,
    cacheRead: 0.1,
    output: 10.0,
  },
  {
    id: 'claude-haiku-5',
    provider: 'Anthropic',
    label: 'Claude Haiku 5.x',
    match: (m) => m.includes('claude') && m.includes('haiku') && /haiku[-_\s]?5/.test(m),
    input: 0.1,
    cacheRead: 0.01,
    output: 0.5,
  },
  {
    id: 'claude-opus-4-legacy',
    provider: 'Anthropic',
    label: 'Claude Opus 4 / 4.1',
    match: (m) =>
      m.includes('claude') && m.includes('opus') && /opus[-_\s]?4(?:[-.]?[01])(?:\b|$|-)/.test(m),
    input: 15.0,
    cacheRead: 1.5,
    output: 75.0,
  },
  {
    id: 'claude-opus-4',
    provider: 'Anthropic',
    label: 'Claude Opus 4.5 / 4.6',
    match: (m) => m.includes('claude') && m.includes('opus'),
    input: 5.0,
    cacheRead: 0.5,
    output: 25.0,
  },
  {
    id: 'claude-haiku-4',
    provider: 'Anthropic',
    label: 'Claude Haiku 4.x / 3.5',
    match: (m) => m.includes('claude') && m.includes('haiku'),
    input: 0.8,
    cacheRead: 0.08,
    output: 4.0,
  },
  {
    id: 'claude-sonnet',
    provider: 'Anthropic',
    label: 'Claude Sonnet 4.x / 3.7',
    match: (m) => m.includes('claude'),
    input: 3.0,
    cacheRead: 0.3,
    output: 15.0,
  },

  // --- OpenAI GPT-6 / GPT-5 / Codex / o-Series Family ---
  {
    id: 'gpt-6-astra',
    provider: 'OpenAI',
    label: 'GPT-6.2 Astra (Flagship)',
    match: (m) => m.includes('astra'),
    input: 8.0,
    cacheRead: 0.4,
    output: 40.0,
  },
  {
    id: 'gpt-6-sol',
    provider: 'OpenAI',
    label: 'GPT-6.x Sol (Core)',
    match: (m) => m.includes('sol'),
    input: 2.0,
    cacheRead: 0.1,
    output: 10.0,
  },
  {
    id: 'gpt-6-terra',
    provider: 'OpenAI',
    label: 'GPT-6.x Terra (Balanced)',
    match: (m) => m.includes('terra'),
    input: 1.0,
    cacheRead: 0.05,
    output: 5.0,
  },
  {
    id: 'gpt-6-luna',
    provider: 'OpenAI',
    label: 'GPT-6 / 5.6 Luna (Fast)',
    match: (m) => m.includes('luna'),
    input: 0.1,
    cacheRead: 0.01,
    output: 0.5,
  },
  {
    id: 'codex-auto-review',
    provider: 'OpenAI',
    label: 'Codex Auto Review',
    match: (m) => m.includes('auto-review') || m.includes('review'),
    input: 1.0,
    cacheRead: 0.05,
    output: 5.0,
    estimated: true,
  },
  {
    id: 'gpt-mini-nano',
    provider: 'OpenAI',
    label: 'GPT Mini / o4-mini',
    match: (m) =>
      (m.includes('gpt') || m.includes('o4') || m.includes('o3')) &&
      (m.includes('mini') || m.includes('nano')),
    input: 0.4,
    cacheRead: 0.1,
    output: 1.6,
  },
  {
    id: 'gpt-5-codex',
    provider: 'OpenAI',
    label: 'GPT-5 / Codex Standard',
    match: (m) => m.includes('gpt-5') || m.includes('codex'),
    input: 2.5,
    cacheRead: 0.25,
    output: 15.0,
  },
  {
    id: 'openai-gpt-o3',
    provider: 'OpenAI',
    label: 'OpenAI GPT-4.1 / o3',
    match: (m) => m.includes('gpt') || /\bo[134]\b/.test(m),
    input: 2.0,
    cacheRead: 0.5,
    output: 8.0,
  },

  // --- xAI Grok Family ---
  {
    id: 'grok-fast',
    provider: 'xAI',
    label: 'Grok Code Fast / Mini',
    match: (m) => m.includes('grok') && (m.includes('fast') || m.includes('mini')),
    input: 0.5,
    cacheRead: 0.125,
    output: 1.5,
  },
  {
    id: 'grok-3',
    provider: 'xAI',
    label: 'Grok 3',
    match: (m) => m.includes('grok-3'),
    input: 3.0,
    cacheRead: 0.75,
    output: 15.0,
  },
  {
    id: 'grok-4',
    provider: 'xAI',
    label: 'Grok 4.5 / 4.x',
    match: (m) => m.includes('grok'),
    input: 2.0,
    cacheRead: 0.5,
    output: 6.0,
  },

  // --- Fallbacks ---
  {
    id: 'gemini-fallback',
    provider: 'Google',
    label: 'Gemini Standard (Est.)',
    match: (m) => m.includes('gemini'),
    input: 2.0,
    cacheRead: 0.2,
    output: 12.0,
    estimated: true,
  },
];

const GENERIC_FALLBACK_RATE = {
  id: 'generic-fallback',
  provider: 'General',
  label: 'Frontier Model (Est.)',
  input: 2.0,
  cacheRead: 0.2,
  output: 10.0,
  estimated: true,
};
function getCatalogRates() {
  return MODEL_PRICING_RULES.map((r) => {
    const isClaude = r.id.startsWith('claude');
    return {
      id: r.id,
      provider: r.provider || 'General',
      label: r.label,
      input: r.input,
      cacheWrite: isClaude ? Math.round(r.input * 1.25 * 1000) / 1000 : r.input,
      cacheRead: r.cacheRead,
      output: r.output,
      estimated: Boolean(r.estimated),
    };
  });
}
function resolveModelPricing(rawModel, agentId = '') {
  const norm = String(rawModel || '').toLowerCase().trim();
  const withCacheWrite = (r) => {
    const isClaude =
      norm.includes('claude') || agentId === 'claudeCode' || r.tierId.startsWith('claude');
    const cacheWrite =
      r.cacheWrite ?? (isClaude ? Math.round(r.input * 1.25 * 1000) / 1000 : r.input);
    return { ...r, cacheWrite };
  };

  for (const rule of MODEL_PRICING_RULES) {
    if (rule.match(norm)) {
      return withCacheWrite({
        tierId: rule.id,
        provider: rule.provider || 'General',
        tierLabel: rule.label,
        input: rule.input,
        cacheRead: rule.cacheRead,
        output: rule.output,
        estimated: Boolean(rule.estimated),
      });
    }
  }

  if (agentId === 'grok') {
    return withCacheWrite({
      tierId: 'grok-4',
      provider: 'xAI',
      tierLabel: 'Grok 4.5 / 4.x (Est.)',
      input: 2.0,
      cacheRead: 0.5,
      output: 6.0,
      estimated: true,
    });
  }
  if (agentId === 'claudeCode') {
    return withCacheWrite({
      tierId: 'claude-sonnet',
      provider: 'Anthropic',
      tierLabel: 'Claude Sonnet (Est.)',
      input: 3.0,
      cacheRead: 0.3,
      output: 15.0,
      estimated: true,
    });
  }
  if (agentId === 'geminiCli') {
    return withCacheWrite({
      tierId: 'gemini-fallback',
      provider: 'Google',
      tierLabel: 'Gemini CLI (Est.)',
      input: 2.0,
      cacheRead: 0.2,
      output: 12.0,
      estimated: true,
    });
  }
  if (agentId === 'codex') {
    return withCacheWrite({
      tierId: 'gpt-6-sol',
      provider: 'OpenAI',
      tierLabel: 'Codex / GPT (Est.)',
      input: 2.0,
      cacheRead: 0.1,
      output: 10.0,
      estimated: true,
    });
  }

  return withCacheWrite({
    tierId: GENERIC_FALLBACK_RATE.id,
    provider: GENERIC_FALLBACK_RATE.provider,
    tierLabel: GENERIC_FALLBACK_RATE.label,
    input: GENERIC_FALLBACK_RATE.input,
    cacheRead: GENERIC_FALLBACK_RATE.cacheRead,
    output: GENERIC_FALLBACK_RATE.output,
    estimated: true,
  });
}
function calculateTokenCost(
  rawModel,
  inputTokens,
  cacheReadTokens,
  outputTokens,
  agentId = '',
  cacheWriteTokens = 0
) {
  const rate = resolveModelPricing(rawModel, agentId);
  const inp = Math.max(0, Number(inputTokens) || 0);
  const cw = Math.max(0, Number(cacheWriteTokens) || 0);
  const cac = Math.max(0, Number(cacheReadTokens) || 0);
  const out = Math.max(0, Number(outputTokens) || 0);

  const inputCostUsd = (inp / 1_000_000) * rate.input + (cw / 1_000_000) * rate.cacheWrite;
  const cacheCostUsd = (cac / 1_000_000) * rate.cacheRead;
  const outputCostUsd = (out / 1_000_000) * rate.output;
  const totalCostUsd = inputCostUsd + cacheCostUsd + outputCostUsd;

  const withoutCacheCostUsd = ((inp + cw + cac) / 1_000_000) * rate.input + outputCostUsd;
  const cacheSavedUsd = Math.max(0, withoutCacheCostUsd - totalCostUsd);

  return {
    rate,
    inputCostUsd,
    cacheCostUsd,
    outputCostUsd,
    totalCostUsd,
    withoutCacheCostUsd,
    cacheSavedUsd,
  };
}
function roundUsd(v, digits = 4) {
  const factor = 10 ** digits;
  return Math.round((Number(v) || 0) * factor) / factor;
}
function getCurrencyInfo(code) {
  const upper = String(code || DEFAULT_CURRENCY).toUpperCase();
  return CURRENCIES[upper] || CURRENCIES[DEFAULT_CURRENCY];
}
function convertUsd(usd, currencyCode = DEFAULT_CURRENCY) {
  const info = getCurrencyInfo(currencyCode);
  return (Number(usd) || 0) * info.rateFromUsd;
}
function formatCurrencyValue(usd, currencyCode = DEFAULT_CURRENCY) {
  const info = getCurrencyInfo(currencyCode);
  const converted = convertUsd(usd, info.code);
  if (converted <= 0) return `${info.symbol}0.00`;
  if (converted < 0.01) return `${info.symbol}${converted.toFixed(3)}`;
  if (converted >= 1000 && info.decimals === 0) {
    return `${info.symbol}${Math.round(converted).toLocaleString('en-US')}`;
  }
  const digits = converted >= 100 && info.decimals === 0 ? 0 : info.decimals;
  return `${info.symbol}${converted.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

exports.getCatalogRates = getCatalogRates;
exports.resolveModelPricing = resolveModelPricing;
exports.calculateTokenCost = calculateTokenCost;
exports.roundUsd = roundUsd;
exports.getCurrencyInfo = getCurrencyInfo;
exports.convertUsd = convertUsd;
exports.formatCurrencyValue = formatCurrencyValue;
exports.DEFAULT_CURRENCY = DEFAULT_CURRENCY;
exports.CURRENCIES = CURRENCIES;
exports.VALID_CURRENCY_CODES = VALID_CURRENCY_CODES;
exports.MODEL_PRICING_RULES = MODEL_PRICING_RULES;

  },
  "./config.mjs": function(module, exports, __require) {
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { DEFAULT_CURRENCY, VALID_CURRENCY_CODES } = __require("./pricing.mjs");
const TOKEN_WEIGHTS = {
  input: 1.0,
  cacheRead: 0.1,
  output: 5.0,
};
const VALID_THEMES = ['obsidian', 'carbon', 'daylight'];
const DEFAULT_CONFIG = {
  version: 1,
  countMode: 'weighted', // 'weighted' | 'non_cache' | 'total'
  currency: DEFAULT_CURRENCY, // 'USD' default
  theme: 'obsidian', // 'obsidian' | 'carbon' | 'daylight'
  demoMode: false,
  enabledAgents: {
    antigravity: true,
    codex: true,
    claudeCode: true,
    geminiCli: true,
    grok: true,
  },
  hud: {
    showFloatingPill: true,
    onlyWhenAgentActive: false,
    compactModeInPlugin: false,
    tasksCollapsed: false,
    showTasksInHud: true,
  },
  taskRead: {
    readUpToTs: 0,
    byTaskId: {},
  },
  pools: {
    antigravityGemini: {
      limit5hM: 10.4,
      limit7dM: 36.5,
      anchor5h: null,
      anchor7d: null,
    },
    antigravityClaude: {
      limit5hM: 0.76,
      limit7dM: 1.51,
      anchor5h: null,
      anchor7d: null,
    },
    claudeCode: {
      limit5hM: 1.5,
      limit7dM: 10.0,
      anchor5h: null,
      anchor7d: null,
    },
  },
};

function resolveSettingsFilePath() {
  const arg = process.argv.find((a) => a.startsWith('--data_dir='));
  if (arg) {
    const val = arg.slice('--data_dir='.length).trim();
    if (val) return path.join(val, 'orbit-model-usage-settings.json');
  }
  if (process.env.ORBIT_USAGE_DATA_DIR) {
    return path.join(process.env.ORBIT_USAGE_DATA_DIR, 'orbit-model-usage-settings.json');
  }
  if (process.env.MODEL_USAGE_DATA_DIR) {
    return path.join(process.env.MODEL_USAGE_DATA_DIR, 'orbit-model-usage-settings.json');
  }
  return path.join(os.homedir(), '.gemini', 'config', 'orbit-model-usage-settings.json');
}
function getSettingsFilePath() {
  return resolveSettingsFilePath();
}

function clampPositive(val, fallback, minVal = 0.05) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < minVal) return fallback;
  return Math.round(num * 100) / 100;
}

function sanitizeAnchor(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pct = Number(raw.officialRemainingPct);
  const used = Number(raw.usedAtCalibration);
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) return null;
  if (!Number.isFinite(used) || used < 0) return null;
  return {
    calibratedAt:
      typeof raw.calibratedAt === 'string' ? raw.calibratedAt : new Date().toISOString(),
    officialRemainingPct: Math.round(pct * 10) / 10,
    usedAtCalibration: used,
    refreshAt: typeof raw.refreshAt === 'string' ? raw.refreshAt : null,
    countMode: typeof raw.countMode === 'string' ? raw.countMode : 'weighted',
  };
}

function sanitizePool(raw, defaults) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    limit5hM: clampPositive(src.limit5hM, defaults.limit5hM, 0.05),
    limit7dM: clampPositive(src.limit7dM, defaults.limit7dM, 0.1),
    anchor5h: sanitizeAnchor(src.anchor5h),
    anchor7d: sanitizeAnchor(src.anchor7d),
  };
}
function sanitizeConfig(raw = {}) {
  const validModes = ['weighted', 'non_cache', 'total'];
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_CONFIG);
  }

  const agentsSrc =
    raw.enabledAgents && typeof raw.enabledAgents === 'object' ? raw.enabledAgents : {};
  const hudSrc = raw.hud && typeof raw.hud === 'object' ? raw.hud : {};
  const countMode = validModes.includes(raw.countMode)
    ? raw.countMode
    : DEFAULT_CONFIG.countMode;
  const rawCurr = String(raw.currency || DEFAULT_CONFIG.currency).toUpperCase();
  const currency = VALID_CURRENCY_CODES.includes(rawCurr)
    ? rawCurr
    : DEFAULT_CONFIG.currency;
  const rawTheme = String(raw.theme || DEFAULT_CONFIG.theme).toLowerCase();
  const theme = VALID_THEMES.includes(rawTheme) ? rawTheme : DEFAULT_CONFIG.theme;

  return {
    version: 1,
    countMode,
    currency,
    theme,
    demoMode: Boolean(raw.demoMode),
    enabledAgents: {
      antigravity: agentsSrc.antigravity !== false,
      codex: agentsSrc.codex !== false,
      claudeCode: agentsSrc.claudeCode !== false,
      geminiCli: agentsSrc.geminiCli !== false,
      grok: agentsSrc.grok !== false,
    },
    hud: {
      showFloatingPill: hudSrc.showFloatingPill !== false,
      onlyWhenAgentActive: Boolean(hudSrc.onlyWhenAgentActive),
      compactModeInPlugin: Boolean(hudSrc.compactModeInPlugin),
      tasksCollapsed: Boolean(hudSrc.tasksCollapsed),
      showTasksInHud: hudSrc.showTasksInHud !== false,
    },
    taskRead: {
      readUpToTs: Number.isFinite(Number(raw.taskRead?.readUpToTs))
        ? Number(raw.taskRead.readUpToTs)
        : 0,
      byTaskId:
        raw.taskRead?.byTaskId && typeof raw.taskRead.byTaskId === 'object'
          ? raw.taskRead.byTaskId
          : {},
    },
    pools: {
      antigravityGemini: sanitizePool(
        raw.pools?.antigravityGemini,
        DEFAULT_CONFIG.pools.antigravityGemini
      ),
      antigravityClaude: sanitizePool(
        raw.pools?.antigravityClaude,
        DEFAULT_CONFIG.pools.antigravityClaude
      ),
      claudeCode: sanitizePool(raw.pools?.claudeCode, DEFAULT_CONFIG.pools.claudeCode),
    },
  };
}
function loadConfig() {
  const filePath = getSettingsFilePath();
  if (!fs.existsSync(filePath)) {
    return structuredClone(DEFAULT_CONFIG);
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return sanitizeConfig(parsed);
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}
function saveConfig(nextConfig) {
  const cleaned = sanitizeConfig({ ...nextConfig, version: 1 });
  const filePath = getSettingsFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(cleaned, null, 2), 'utf8');
  return cleaned;
}

exports.getSettingsFilePath = getSettingsFilePath;
exports.sanitizeConfig = sanitizeConfig;
exports.loadConfig = loadConfig;
exports.saveConfig = saveConfig;
exports.TOKEN_WEIGHTS = TOKEN_WEIGHTS;
exports.VALID_THEMES = VALID_THEMES;
exports.DEFAULT_CONFIG = DEFAULT_CONFIG;

  },
  "./agy-quota.mjs": function(module, exports, __require) {
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFile } = require("node:child_process");
const AGY_OFFICIAL_TTL_MS = 60_000;
const AGY_AUTH_RETRY_MS = 30_000;
const AGY_MAX_STALE_MS = 15 * 60_000;
const AGY_CMD_TIMEOUT_MS = 30_000;
const AGY_FIRST_WAIT_MS = 4_500;

const HOME = os.homedir();
const CACHE_PATH = path.join(HOME, '.gemini', 'config', 'orbit-usage-agy-cache.json');

let memoryCache = null;
let inFlightPromise = null;
function findAgyBinary() {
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
      path.join(HOME, 'Library', 'Application Support', 'Antigravity', 'bin', 'agy'),
      '/usr/bin/agy'
    );
  }

  for (const cand of candidates) {
    if (!cand) continue;
    try {
      if (process.platform === 'win32') {
        if (fs.existsSync(cand)) return cand;
      } else {
        fs.accessSync(cand, fs.constants.X_OK);
        return cand;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function normalizeResetTime(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms) || ms <= 86_400_000) return null;
  return new Date(ms).toISOString();
}

function parseAgyUsageJson(stdout) {
  const text = String(stdout || '').trim();
  if (!text) return null;

  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
      payload = JSON.parse(text.slice(start, end + 1));
    } catch {
      return null;
    }
  }

  const groups = payload?.command?.data?.groups;
  if (!Array.isArray(groups) || groups.length === 0) return null;

  const buckets = {
    gemini5h: null,
    gemini7d: null,
    claude5h: null,
    claude7d: null,
  };

  for (const grp of groups) {
    const gName = String(grp?.name || '').toLowerCase();
    const isGeminiGroup = gName.includes('gemini');
    const isThirdPartyGroup =
      gName.includes('claude') || gName.includes('gpt') || gName.includes('3p');

    for (const b of grp?.buckets || []) {
      const id = String(b?.id || '').toLowerCase();
      const win = String(b?.window || '').toLowerCase();
      const frac = Number(b?.remaining_fraction);
      if (!Number.isFinite(frac)) continue;

      const parsedBucket = {
        id: b.id || '',
        remainingFraction: Math.max(0, Math.min(1, frac)),
        resetTime: normalizeResetTime(b.reset_time),
        description: typeof b.description === 'string' ? b.description : null,
      };

      if (id === 'gemini-5h' || (isGeminiGroup && win === '5h')) {
        buckets.gemini5h = parsedBucket;
      } else if (
        id === 'gemini-weekly' ||
        (isGeminiGroup && (win === 'weekly' || win === '7d'))
      ) {
        buckets.gemini7d = parsedBucket;
      } else if (id === '3p-5h' || (isThirdPartyGroup && win === '5h')) {
        buckets.claude5h = parsedBucket;
      } else if (
        id === '3p-weekly' ||
        (isThirdPartyGroup && (win === 'weekly' || win === '7d'))
      ) {
        buckets.claude7d = parsedBucket;
      }
    }
  }

  const hasAny = Boolean(
    buckets.gemini5h || buckets.gemini7d || buckets.claude5h || buckets.claude7d
  );
  if (!hasAny) return null;

  return {
    buckets,
    groups: groups.map((g) => ({
      name: g.name || '',
      description: g.description || '',
    })),
  };
}

function readDiskCache() {
  try {
    if (!fs.existsSync(CACHE_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
    if (!raw || typeof raw !== 'object' || !Number.isFinite(Number(raw.fetchedAt))) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

function writeDiskCache(record) {
  try {
    fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
    const tmpPath = `${CACHE_PATH}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(record, null, 2), 'utf8');
    fs.renameSync(tmpPath, CACHE_PATH);
  } catch {
    // Non-fatal in read-only environments
  }
}

function runAgyUsageProcess(agyBin) {
  return new Promise((resolve) => {
    const now = Date.now();
    const extraPath = [
      path.dirname(agyBin),
      path.join(HOME, '.local', 'bin'),
      '/opt/homebrew/bin',
      '/usr/local/bin',
      '/usr/bin',
      '/bin',
    ].join(path.delimiter);
    const env = {
      ...process.env,
      HOME,
      PATH: process.env.PATH ? `${extraPath}${path.delimiter}${process.env.PATH}` : extraPath,
    };

    execFile(
      agyBin,
      ['usage', '--json'],
      { timeout: AGY_CMD_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024, env },
      (err, stdout, stderr) => {
        const combinedErr = `${stderr || ''} ${stdout || ''} ${err?.message || ''}`;
        const parsed = parseAgyUsageJson(stdout);
        if (parsed) {
          const rec = {
            installed: true,
            path: agyBin,
            state: 'live',
            fetchedAt: Date.now(),
            updatedAt: new Date().toISOString(),
            error: null,
            data: parsed,
          };
          memoryCache = rec;
          writeDiskCache(rec);
          resolve(rec);
          return;
        }

        const isNotSignedIn =
          combinedErr.toLowerCase().includes('please sign in') ||
          combinedErr.toLowerCase().includes('not authenticated') ||
          combinedErr.toLowerCase().includes('unauthorized');

        const prevValid = memoryCache?.state === 'live' ? memoryCache : readDiskCache();
        if (
          !isNotSignedIn &&
          prevValid?.state === 'live' &&
          now - prevValid.fetchedAt < AGY_MAX_STALE_MS
        ) {
          memoryCache = {
            ...prevValid,
            lastError: combinedErr.trim().slice(0, 160),
          };
          resolve(memoryCache);
          return;
        }

        const failRec = {
          installed: true,
          path: agyBin,
          state: isNotSignedIn ? 'not_signed_in' : 'error',
          fetchedAt: Date.now(),
          updatedAt: new Date().toISOString(),
          error: isNotSignedIn
            ? 'Not signed in to agy CLI (run `agy` once in your terminal to complete Google sign-in)'
            : combinedErr.trim().slice(0, 160) || 'Unable to fetch official quota from agy CLI',
          data: null,
        };
        memoryCache = failRec;
        writeDiskCache(failRec);
        resolve(failRec);
      }
    );
  });
}

function triggerRefresh(agyBin) {
  if (!inFlightPromise) {
    inFlightPromise = runAgyUsageProcess(agyBin).finally(() => {
      inFlightPromise = null;
    });
  }
  return inFlightPromise;
}
async function getOfficialAntigravityQuota({ force = false } = {}) {
  const agyBin = findAgyBinary();
  if (!agyBin) {
    return {
      installed: false,
      path: null,
      state: 'not_installed',
      updatedAt: null,
      error: null,
      data: null,
    };
  }

  const disk = readDiskCache();
  if (disk && (!memoryCache || disk.fetchedAt > memoryCache.fetchedAt)) {
    memoryCache = disk;
  }

  const now = Date.now();
  const cached = memoryCache;
  const age = cached ? now - cached.fetchedAt : Infinity;
  const ttl = cached?.state === 'live' ? AGY_OFFICIAL_TTL_MS : AGY_AUTH_RETRY_MS;

  if (force) {
    return await triggerRefresh(agyBin);
  }

  if (cached && age < ttl) {
    return { ...cached, installed: true, path: agyBin };
  }

  if (cached && cached.state === 'live' && age < AGY_MAX_STALE_MS) {
    triggerRefresh(agyBin);
    return { ...cached, installed: true, path: agyBin };
  }

  const fetchP = triggerRefresh(agyBin);
  const timeoutP = new Promise((resolve) =>
    setTimeout(
      () =>
        resolve(
          cached || {
            installed: true,
            path: agyBin,
            state: 'loading',
            updatedAt: null,
            error: null,
            data: null,
          }
        ),
      AGY_FIRST_WAIT_MS
    )
  );
  return await Promise.race([fetchP, timeoutP]);
}

exports.getOfficialAntigravityQuota = getOfficialAntigravityQuota;
exports.findAgyBinary = findAgyBinary;

  },
  "./grok-quota.mjs": function(module, exports, __require) {
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFile } = require("node:child_process");
const GROK_OFFICIAL_TTL_MS = 120_000;
const GROK_UNSUPPORTED_TTL_MS = 10 * 60_000;
const GROK_CMD_TIMEOUT_MS = 10_000;

const HOME = os.homedir();
const CACHE_PATH = path.join(HOME, '.gemini', 'config', 'orbit-usage-grok-cache.json');

let memoryCache = null;
let inFlight = null;
function findGrokBinary() {
  const candidates = [];
  if (process.env.GROK_BIN) candidates.push(process.env.GROK_BIN);
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
    candidates.push(
      path.join(HOME, '.grok', 'bin', 'grok.exe'),
      path.join(localApp, 'grok', 'bin', 'grok.exe')
    );
  } else {
    candidates.push(
      path.join(HOME, '.grok', 'bin', 'grok'),
      path.join(HOME, '.local', 'bin', 'grok'),
      '/opt/homebrew/bin/grok',
      '/usr/local/bin/grok'
    );
  }
  for (const cand of candidates) {
    if (!cand) continue;
    try {
      if (process.platform === 'win32') {
        if (fs.existsSync(cand)) return cand;
      } else {
        fs.accessSync(cand, fs.constants.X_OK);
        return cand;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function parseGrokUsageJson(stdout) {
  const text = String(stdout || '').trim();
  if (!text) return null;
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    const s = text.indexOf('{');
    const e = text.lastIndexOf('}');
    if (s === -1 || e <= s) return null;
    try {
      obj = JSON.parse(text.slice(s, e + 1));
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;

  const extractPct = (node) => {
    if (!node || typeof node !== 'object') return null;
    if (Number.isFinite(Number(node.remaining_fraction))) {
      return Math.max(0, Math.min(100, Math.round(Number(node.remaining_fraction) * 1000) / 10));
    }
    if (Number.isFinite(Number(node.remaining_percent ?? node.percent_remaining))) {
      return Math.max(
        0,
        Math.min(
          100,
          Math.round(Number(node.remaining_percent ?? node.percent_remaining) * 10) / 10
        )
      );
    }
    if (Number.isFinite(Number(node.used_percent ?? node.used_percentage))) {
      const used = Number(node.used_percent ?? node.used_percentage);
      return Math.max(0, Math.min(100, Math.round((100 - used) * 10) / 10));
    }
    return null;
  };

  const primaryNode = obj.weekly || obj.primary || obj.plan || obj.limit || obj;
  const remainingPercent = extractPct(primaryNode);
  if (remainingPercent === null) return null;

  const rawReset = primaryNode.reset_time || primaryNode.resets_at || obj.reset_time || null;
  let resetTime = null;
  if (typeof rawReset === 'number' && rawReset > 1_000_000_000) {
    resetTime = new Date(rawReset < 1e12 ? rawReset * 1000 : rawReset).toISOString();
  } else if (typeof rawReset === 'string') {
    const ms = Date.parse(rawReset);
    if (Number.isFinite(ms) && ms > 86_400_000) resetTime = new Date(ms).toISOString();
  }

  return {
    remainingPercent,
    resetTime,
    planType: obj.plan_type || obj.tier || obj.plan?.name || null,
  };
}

function readDiskCache() {
  try {
    if (!fs.existsSync(CACHE_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
    return raw && Number.isFinite(Number(raw.fetchedAt)) ? raw : null;
  } catch {
    return null;
  }
}

function writeDiskCache(rec) {
  try {
    fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
    const tmp = `${CACHE_PATH}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(rec, null, 2), 'utf8');
    fs.renameSync(tmp, CACHE_PATH);
  } catch {
    // Non-fatal
  }
}

function runGrokUsage(grokBin) {
  return new Promise((resolve) => {
    execFile(
      grokBin,
      ['usage', '--json'],
      { timeout: GROK_CMD_TIMEOUT_MS, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        const parsed = parseGrokUsageJson(stdout);
        if (parsed) {
          const rec = {
            installed: true,
            path: grokBin,
            state: 'live',
            fetchedAt: Date.now(),
            updatedAt: new Date().toISOString(),
            error: null,
            data: parsed,
          };
          memoryCache = rec;
          writeDiskCache(rec);
          resolve(rec);
          return;
        }
        const msg = `${stderr || ''} ${stdout || ''} ${err?.message || ''}`.trim();
        const rec = {
          installed: true,
          path: grokBin,
          state: 'unavailable',
          fetchedAt: Date.now(),
          updatedAt: new Date().toISOString(),
          error:
            msg.slice(0, 160) ||
            'Grok CLI has not returned plan quota (check `/usage` inside grok)',
          data: null,
        };
        memoryCache = rec;
        writeDiskCache(rec);
        resolve(rec);
      }
    );
  });
}
async function getOfficialGrokQuota({ force = false } = {}) {
  const grokBin = findGrokBinary();
  if (!grokBin) {
    return {
      installed: false,
      path: null,
      state: 'not_installed',
      updatedAt: null,
      error: null,
      data: null,
    };
  }

  const disk = readDiskCache();
  if (disk && (!memoryCache || disk.fetchedAt > memoryCache.fetchedAt)) {
    memoryCache = disk;
  }

  const now = Date.now();
  const cached = memoryCache;
  const age = cached ? now - cached.fetchedAt : Infinity;
  const ttl = cached?.state === 'live' ? GROK_OFFICIAL_TTL_MS : GROK_UNSUPPORTED_TTL_MS;

  if (!force && cached && age < ttl) {
    return { ...cached, installed: true, path: grokBin };
  }

  if (!inFlight) {
    inFlight = runGrokUsage(grokBin).finally(() => {
      inFlight = null;
    });
  }

  if (force || !cached) {
    return await Promise.race([
      inFlight,
      new Promise((resolve) =>
        setTimeout(
          () =>
            resolve(
              cached || {
                installed: true,
                path: grokBin,
                state: 'unavailable',
                updatedAt: null,
                error: null,
                data: null,
              }
            ),
          2500
        )
      ),
    ]);
  }

  return { ...cached, installed: true, path: grokBin };
}

exports.getOfficialGrokQuota = getOfficialGrokQuota;
exports.findGrokBinary = findGrokBinary;

  },
  "./demo-data.mjs": function(module, exports, __require) {
/**
 * ORBIT // Realistic Multi-Agent Sample Telemetry Generator
 * ------------------------------------------------------------------
 * Provides deterministic, time-relative synthetic agent events & official
 * quota snapshots when Demo Mode is enabled so users can explore every
 * chart, filter, currency, and quota pool on a fresh machine.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
function buildDemoTelemetry(now = Date.now(), scanCutoffMs = null) {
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

exports.buildDemoTelemetry = buildDemoTelemetry;

  },
  "./scanners.mjs": function(module, exports, __require) {
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const readline = require("node:readline");
const MAX_SINGLE_FILE_BYTES = 512 * 1024 * 1024;
const CODEX_BINARY_SEARCH_THRESHOLD_BYTES = 32 * 1024 * 1024;
const CODEX_MAX_LINE_BYTES = 512 * 1024;
const TITLE_MAX_LENGTH = 56;
const HOME = os.homedir();
const DISK_CACHE_PATH = path.join(HOME, '.gemini', 'config', 'orbit-usage-scan-cache.json');
const DISK_CACHE_VERSION = 1;
const MAX_DISK_CACHE_ENTRIES = 600;
const MAX_DISK_CACHE_EVENTS = 45_000;

const FILE_PARSE_CACHE = new Map();
let diskCacheLoaded = false;
let diskCacheDirty = false;
let diskCacheSaveTimer = null;

function ensureDiskCacheLoaded() {
  if (diskCacheLoaded) return;
  diskCacheLoaded = true;
  try {
    if (!fs.existsSync(DISK_CACHE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(DISK_CACHE_PATH, 'utf8'));
    if (raw?.version !== DISK_CACHE_VERSION || !raw.entries || typeof raw.entries !== 'object') {
      return;
    }
    for (const [k, v] of Object.entries(raw.entries)) {
      if (v && Number.isFinite(v.mtimeMs) && Number.isFinite(v.size) && v.parsed) {
        FILE_PARSE_CACHE.set(k, v);
      }
    }
  } catch {
    // Rebuild cache silently on next scan if corrupted
  }
}

function flushDiskCacheNow() {
  if (!diskCacheDirty) return;
  diskCacheDirty = false;
  try {
    const entries = {};
    const all = Array.from(FILE_PARSE_CACHE.entries());
    const slice =
      all.length > MAX_DISK_CACHE_ENTRIES ? all.slice(-MAX_DISK_CACHE_ENTRIES) : all;
    let totalEvents = 0;
    for (let i = slice.length - 1; i >= 0; i--) {
      const [k, v] = slice[i];
      const evLen = Array.isArray(v?.parsed?.events) ? v.parsed.events.length : 0;
      if (totalEvents + evLen > MAX_DISK_CACHE_EVENTS) continue;
      totalEvents += evLen;
      entries[k] = v;
    }
    fs.mkdirSync(path.dirname(DISK_CACHE_PATH), { recursive: true });
    const tmp = `${DISK_CACHE_PATH}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify({ version: DISK_CACHE_VERSION, entries }), 'utf8');
    fs.renameSync(tmp, DISK_CACHE_PATH);
  } catch {
    // Non-fatal in sandboxed / read-only environments
  }
}

function scheduleDiskCacheSave() {
  diskCacheDirty = true;
  if (diskCacheSaveTimer) return;
  diskCacheSaveTimer = setTimeout(() => {
    diskCacheSaveTimer = null;
    flushDiskCacheNow();
  }, 400);
  if (typeof diskCacheSaveTimer.unref === 'function') {
    diskCacheSaveTimer.unref();
  }
}
function flushScanCache() {
  if (diskCacheSaveTimer) {
    clearTimeout(diskCacheSaveTimer);
    diskCacheSaveTimer = null;
  }
  flushDiskCacheNow();
}

function getRawCacheEntry(filePath) {
  ensureDiskCacheLoaded();
  return FILE_PARSE_CACHE.get(filePath) || null;
}

function getCachedFile(filePath, mtimeMs, size) {
  ensureDiskCacheLoaded();
  const hit = FILE_PARSE_CACHE.get(filePath);
  if (hit && hit.mtimeMs === mtimeMs && hit.size === size) {
    return hit.parsed;
  }
  return null;
}

function setCachedFile(filePath, mtimeMs, size, parsed) {
  ensureDiskCacheLoaded();
  if (FILE_PARSE_CACHE.size > 4000) {
    const firstKey = FILE_PARSE_CACHE.keys().next().value;
    if (firstKey) FILE_PARSE_CACHE.delete(firstKey);
  }
  FILE_PARSE_CACHE.set(filePath, { mtimeMs, size, parsed });
  scheduleDiskCacheSave();
}

function truncateTitle(text) {
  const clean = String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  return clean.length > TITLE_MAX_LENGTH ? `${clean.slice(0, TITLE_MAX_LENGTH)}…` : clean;
}

function extractAntigravityTitle(rawContent) {
  if (!rawContent || typeof rawContent !== 'string') return '';
  const match = rawContent.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
  return truncateTitle(match ? match[1] : rawContent);
}

function findRecentFiles(
  rootDir,
  ext,
  cutoffMs,
  maxDepth = 6,
  maxBytes = MAX_SINGLE_FILE_BYTES
) {
  const found = [];
  if (!rootDir || !fs.existsSync(rootDir)) return found;

  function walk(dir, depth) {
    if (depth < 0) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full, depth - 1);
      } else if (ent.name.endsWith(ext)) {
        try {
          const st = fs.statSync(full);
          if (st.size === 0 || st.size > maxBytes) continue;
          if (cutoffMs !== null && st.mtimeMs < cutoffMs) continue;
          found.push({ path: full, mtimeMs: st.mtimeMs, size: st.size });
        } catch {
          // Skip unreadable files
        }
      }
    }
  }

  walk(rootDir, maxDepth);
  return found.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

/**
 * 1. Antigravity Local Conversation Scanner
 * Supports both flat `~/.gemini/antigravity/brain/<convId>` and nested
 * `~/.gemini/<variant>/brain/v1/.../<convId>/.system_generated/logs/transcript.jsonl`.
 */
async function parseAntigravityFile(transcriptPath, convId, mtimeMs, size) {
  const cached = getCachedFile(transcriptPath, mtimeMs, size);
  if (cached) return cached;

  let title = '';
  let lastStep = null;
  let lastCompletedAt = 0;
  const convEvents = [];

  const rl = readline.createInterface({
    input: fs.createReadStream(transcriptPath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line) continue;
    const needTitle = !title && line.includes('"USER_INPUT"');
    const isModelStep = line.includes('"PLANNER_RESPONSE"') || line.includes('"input_tokens"');
    const isAnyStep = line.includes('"step_index"');
    if (!needTitle && !isModelStep && !isAnyStep) continue;

    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }

    const stepTs = entry.created_at
      ? Date.parse(entry.created_at)
      : entry.timestamp
        ? Date.parse(entry.timestamp)
        : NaN;
    if (!Number.isNaN(stepTs)) {
      const hasTools = Array.isArray(entry.tool_calls) && entry.tool_calls.length > 0;
      const hasContent = typeof entry.content === 'string' && entry.content.trim().length > 0;
      lastStep = {
        ts: stepTs,
        type: entry.type,
        status: entry.status,
        hasTools,
        hasContent,
      };
      if (
        entry.type === 'PLANNER_RESPONSE' &&
        entry.status === 'DONE' &&
        !hasTools &&
        hasContent
      ) {
        lastCompletedAt = Math.max(lastCompletedAt, stepTs);
      }
    }

    if (needTitle && entry.type === 'USER_INPUT') {
      title = extractAntigravityTitle(entry.content);
      continue;
    }
    if (Number.isNaN(stepTs)) continue;

    const u = entry.usage && typeof entry.usage === 'object' ? entry.usage : entry;
    const isModelResponse =
      entry.type === 'PLANNER_RESPONSE' ||
      (entry.source === 'MODEL' &&
        entry.type !== 'GENERIC' &&
        (typeof u.input_tokens === 'number' || typeof u.output_tokens === 'number'));
    if (!isModelResponse) continue;
    const inputTokens = Number(u.input_tokens) || 0;
    const cacheReadTokens = Number(u.cache_read_tokens || u.cache_read_input_tokens) || 0;
    const outputTokens = Number(u.output_tokens) || 0;
    if (inputTokens === 0 && cacheReadTokens === 0 && outputTokens === 0) continue;

    convEvents.push({
      agent: 'antigravity',
      convId: `ag:${convId}`,
      ts: stepTs,
      model: entry.model || u.model || 'unknown',
      inputTokens,
      cacheReadTokens,
      outputTokens,
    });
  }

  const parsed = {
    convId: `ag:${convId}`,
    title: title || `Antigravity ${convId.slice(0, 8)}`,
    events: convEvents,
    lastStep,
    lastCompletedAt,
  };
  setCachedFile(transcriptPath, mtimeMs, size, parsed);
  return parsed;
}

function discoverConversationLogsInBrain(brainDir, maxDepth = 6) {
  const results = [];
  let folderCount = 0;

  function walk(currDir, depth) {
    if (depth < 0) return;
    const sysLogs = path.join(currDir, '.system_generated', 'logs');
    if (fs.existsSync(sysLogs)) {
      folderCount += 1;
      const convId = path.basename(currDir);
      const primary = path.join(sysLogs, 'transcript.jsonl');
      const fallback = path.join(sysLogs, 'transcript_full.jsonl');
      const transcriptPath = fs.existsSync(primary)
        ? primary
        : fs.existsSync(fallback)
          ? fallback
          : null;
      if (transcriptPath) {
        results.push({ convId, transcriptPath });
      }
      return;
    }

    let entries = [];
    try {
      entries = fs.readdirSync(currDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (
        !ent.isDirectory() ||
        ent.name.startsWith('.') ||
        ent.name === 'tempmediaStorage' ||
        ent.name === 'scratch' ||
        ent.name === 'browser_sandbox'
      ) {
        continue;
      }
      if (depth === maxDepth) folderCount += 1;
      walk(path.join(currDir, ent.name), depth - 1);
    }
  }

  walk(brainDir, maxDepth);
  return { results, folderCount };
}
async function scanAntigravity(scanCutoffMs) {
  const brainDirs = [];
  if (process.env.ANTIGRAVITY_BRAIN_DIR) {
    if (fs.existsSync(process.env.ANTIGRAVITY_BRAIN_DIR)) {
      brainDirs.push(process.env.ANTIGRAVITY_BRAIN_DIR);
    }
  } else {
    const geminiRoot = path.join(HOME, '.gemini');
    if (fs.existsSync(geminiRoot)) {
      try {
        for (const ent of fs.readdirSync(geminiRoot, { withFileTypes: true })) {
          if (!ent.isDirectory()) continue;
          const cand = path.join(geminiRoot, ent.name, 'brain');
          if (fs.existsSync(cand)) brainDirs.push(cand);
        }
      } catch {
        // Ignore unreadable root
      }
    }
  }

  const installed = brainDirs.length > 0;
  const events = [];
  const conversations = [];
  let brainFolderCount = 0;
  let transcriptCount = 0;

  const mcpRegistered =
    fs.existsSync(
      path.join(
        HOME,
        '.gemini',
        'antigravity',
        'mcp',
        'orbit-usage_orbit-usage',
        'open_model_usage.json'
      )
    ) ||
    fs.existsSync(
      path.join(
        HOME,
        '.gemini',
        'antigravity',
        'mcp',
        'model-usage_model-usage',
        'open_model_usage.json'
      )
    );
  const pluginDirExists =
    fs.existsSync(
      path.join(HOME, '.gemini', 'config', 'plugins', 'orbit-usage', 'plugin.json')
    ) ||
    fs.existsSync(
      path.join(HOME, '.gemini', 'config', 'plugins', 'model-usage', 'plugin.json')
    );

  if (!installed) {
    return {
      installed: false,
      brainDirs,
      brainFolderCount,
      transcriptCount,
      mcpRegistered,
      pluginDirExists,
      events,
      conversations,
    };
  }

  const now = Date.now();
  for (const brainDir of brainDirs) {
    const { results, folderCount } = discoverConversationLogsInBrain(brainDir, 6);
    brainFolderCount += folderCount;
    transcriptCount += results.length;

    for (const { convId, transcriptPath } of results) {
      let st;
      try {
        st = fs.statSync(transcriptPath);
        if (st.size === 0 || st.size > MAX_SINGLE_FILE_BYTES) continue;
        if (scanCutoffMs !== null && st.mtimeMs < scanCutoffMs) continue;
      } catch {
        continue;
      }

      const parsed = await parseAntigravityFile(transcriptPath, convId, st.mtimeMs, st.size);
      const filteredEvents =
        scanCutoffMs === null
          ? parsed.events
          : parsed.events.filter((e) => e.ts >= scanCutoffMs);
      for (const ev of filteredEvents) events.push(ev);

      const lastStep = parsed.lastStep;
      const isFinalReply =
        lastStep &&
        lastStep.type === 'PLANNER_RESPONSE' &&
        lastStep.status === 'DONE' &&
        !lastStep.hasTools &&
        lastStep.hasContent;
      const isRunning = now - st.mtimeMs < 180_000 && Boolean(lastStep) && !isFinalReply;

      if (filteredEvents.length > 0 || isRunning) {
        conversations.push({
          id: parsed.convId,
          agent: 'antigravity',
          title: parsed.title,
          events: filteredEvents,
          taskState: isRunning ? 'running' : 'idle',
          lastUpdatedAt: Math.max(st.mtimeMs, lastStep?.ts || 0),
          lastCompletedAt: parsed.lastCompletedAt || (isFinalReply ? lastStep.ts : 0),
        });
      }
    }
  }

  return {
    installed,
    brainDirs,
    brainFolderCount,
    transcriptCount,
    mcpRegistered,
    pluginDirExists,
    events,
    conversations,
  };
}

/**
 * 2. OpenAI Codex Local Session Scanner
 * Uses O(log N) timestamp binary search + incremental byte-offset continuation
 * + zero-copy line length bounding for multi-gigabyte JSONL logs.
 */
const CODEX_TS_RE = /"timestamp":"(\d{4}-\d{2}-\d{2}T[^"]+)"/;

function probeCodexTimestampAfter(fd, fileSize, startPos) {
  const probeBuf = Buffer.allocUnsafe(65536);
  const steps = [0, 262_144, 1_048_576, 4_194_304, 12_582_912, 28_311_552, 64_000_000];
  for (const delta of steps) {
    const pos = startPos + delta;
    if (pos >= fileSize) return { ts: Infinity, pos: fileSize };
    const len = Math.min(probeBuf.length, fileSize - pos);
    const n = fs.readSync(fd, probeBuf, 0, len, pos);
    if (n <= 0) break;
    const str = probeBuf.toString('utf8', 0, n);
    const m = str.match(CODEX_TS_RE);
    if (m) {
      const ts = Date.parse(m[1]);
      if (Number.isFinite(ts)) {
        return { ts, pos: pos + (m.index || 0) };
      }
    }
  }
  return { ts: Infinity, pos: fileSize };
}

function findCodexOffsetByTimestamp(fd, fileSize, cutoffMs) {
  let lo = 0;
  let hi = fileSize;
  for (let i = 0; i < 24 && hi - lo > 131_072; i++) {
    const mid = Math.floor((lo + hi) / 2);
    const probe = probeCodexTimestampAfter(fd, fileSize, mid);
    if (probe.ts < cutoffMs) {
      lo = Math.max(mid + 1, probe.pos);
    } else {
      hi = mid;
    }
  }
  return Math.max(0, lo - 2 * 1024 * 1024);
}

function readCodexHeadMeta(fd, fileSize) {
  let title = '';
  let model = '';
  const readLen = Math.min(262_144, fileSize);
  if (readLen <= 0) return { title, model };
  const buf = Buffer.allocUnsafe(readLen);
  const n = fs.readSync(fd, buf, 0, readLen, 0);
  const lines = buf.toString('utf8', 0, n).split('\n');
  for (const line of lines) {
    if (!line || line.length > CODEX_MAX_LINE_BYTES) continue;
    const isMeta = line.includes('"turn_context"') || line.includes('"session_meta"');
    const isTitle = !title && line.includes('"user_message"');
    if (!isMeta && !isTitle) continue;
    try {
      const entry = JSON.parse(line);
      if (isMeta && !model) {
        const m = entry.payload?.model || entry.model;
        if (typeof m === 'string' && m.trim()) model = m.trim();
      }
      if (isTitle && entry.payload?.type === 'user_message') {
        const msg = entry.payload?.message;
        if (typeof msg === 'string' && msg.trim()) title = truncateTitle(msg);
      }
      if (title && model) break;
    } catch {
      // Ignore malformed line
    }
  }
  return { title, model };
}

function findLastCodexModelBefore(fd, startOffset) {
  if (startOffset <= 0) return '';
  const windowSize = 512 * 1024;
  const maxLookback = 64 * 1024 * 1024;
  const minPos = Math.max(0, startOffset - maxLookback);
  const buf = Buffer.allocUnsafe(windowSize);
  let cursor = startOffset;

  while (cursor > minPos) {
    const readStart = Math.max(minPos, cursor - windowSize);
    const toRead = cursor - readStart;
    const n = fs.readSync(fd, buf, 0, toRead, readStart);
    if (n <= 0) break;
    const text = buf.toString('utf8', 0, n);
    if (text.includes('"turn_context"') || text.includes('"session_meta"')) {
      const lines = text.split('\n');
      for (let i = lines.length - 1; i >= 0; i--) {
        const l = lines[i];
        if (!l || l.length > CODEX_MAX_LINE_BYTES) continue;
        if (!l.includes('"turn_context"') && !l.includes('"session_meta"')) continue;
        try {
          const entry = JSON.parse(l);
          const m = entry.payload?.model || entry.model;
          if (typeof m === 'string' && m.trim()) return m.trim();
        } catch {
          // Ignore partial line
        }
      }
    }
    cursor = readStart;
  }
  return '';
}

function streamCodexLines(filePath, startOffset, skipFirstPartial, onLine) {
  return new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath, {
      start: startOffset,
      highWaterMark: 1024 * 1024,
    });
    let chunks = [];
    let pendingLen = 0;
    let droppingLine = Boolean(skipFirstPartial);

    stream.on('data', (buf) => {
      let pos = 0;
      while (pos < buf.length) {
        const nl = buf.indexOf(0x0a, pos);
        if (nl === -1) {
          if (!droppingLine) {
            const segLen = buf.length - pos;
            if (pendingLen + segLen > CODEX_MAX_LINE_BYTES) {
              chunks = [];
              pendingLen = 0;
              droppingLine = true;
            } else {
              chunks.push(pos === 0 ? buf : buf.subarray(pos));
              pendingLen += segLen;
            }
          }
          break;
        }
        if (droppingLine) {
          droppingLine = false;
        } else {
          const segLen = nl - pos;
          if (pendingLen + segLen <= CODEX_MAX_LINE_BYTES) {
            let lineStr = '';
            if (chunks.length === 0) {
              lineStr = buf.toString('utf8', pos, nl);
            } else {
              if (segLen > 0) chunks.push(buf.subarray(pos, nl));
              lineStr = Buffer.concat(chunks, pendingLen + segLen).toString('utf8');
            }
            if (lineStr) onLine(lineStr);
          }
          chunks = [];
          pendingLen = 0;
        }
        pos = nl + 1;
      }
    });

    stream.on('end', () => {
      if (!droppingLine && pendingLen > 0 && pendingLen <= CODEX_MAX_LINE_BYTES) {
        const lineStr =
          chunks.length === 1
            ? chunks[0].toString('utf8')
            : Buffer.concat(chunks, pendingLen).toString('utf8');
        if (lineStr) onLine(lineStr);
      }
      resolve();
    });

    stream.on('error', reject);
  });
}

async function parseCodexFile(file, neededCutoffMs = null) {
  const hit = getRawCacheEntry(file.path);
  const cachedParsed = hit?.parsed || null;
  const cacheCoversRange =
    cachedParsed &&
    (cachedParsed.coveredFromMs === 0 ||
      (neededCutoffMs !== null &&
        Number.isFinite(cachedParsed.coveredFromMs) &&
        cachedParsed.coveredFromMs <= neededCutoffMs));

  if (cacheCoversRange && hit.mtimeMs === file.mtimeMs && hit.size === file.size) {
    return cachedParsed;
  }

  const convId = path.basename(file.path, '.jsonl');
  let currentModel = 'codex';
  let title = '';
  let prevTotalTokens = -1;
  let lastEventType = '';
  let lastEventTs = 0;
  let lastCompletedAt = 0;
  let latestRateLimit = null;
  let latestRateLimitTs = 0;
  let convEvents = [];
  let startOffset = 0;
  let coveredFromMs = 0;
  let skipFirstPartial = false;

  if (
    cacheCoversRange &&
    Number.isFinite(cachedParsed.scannedUpToByte) &&
    cachedParsed.scannedUpToByte > 0 &&
    file.size > cachedParsed.scannedUpToByte
  ) {
    currentModel = cachedParsed.lastModel || 'codex';
    title = cachedParsed.title || '';
    prevTotalTokens = Number.isFinite(cachedParsed.prevTotalTokens)
      ? cachedParsed.prevTotalTokens
      : -1;
    lastEventType = cachedParsed.lastEventType || '';
    lastEventTs = cachedParsed.lastEventTs || 0;
    lastCompletedAt = cachedParsed.lastCompletedAt || 0;
    latestRateLimit = cachedParsed.latestRateLimit || null;
    latestRateLimitTs = cachedParsed.latestRateLimitTs || 0;
    convEvents = [...(cachedParsed.events || [])];
    startOffset = cachedParsed.scannedUpToByte;
    coveredFromMs = cachedParsed.coveredFromMs;
    skipFirstPartial = false;
  } else if (file.size > CODEX_BINARY_SEARCH_THRESHOLD_BYTES && neededCutoffMs !== null) {
    let fd = null;
    try {
      fd = fs.openSync(file.path, 'r');
      const headMeta = readCodexHeadMeta(fd, file.size);
      if (headMeta.title) title = headMeta.title;
      if (headMeta.model) currentModel = headMeta.model;
      startOffset = findCodexOffsetByTimestamp(fd, file.size, neededCutoffMs);
      if (startOffset > 0) {
        const backModel = findLastCodexModelBefore(fd, startOffset);
        if (backModel) currentModel = backModel;
        skipFirstPartial = true;
        coveredFromMs = neededCutoffMs;
      } else {
        coveredFromMs = 0;
      }
    } catch {
      startOffset = 0;
      coveredFromMs = 0;
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // Ignore close error
        }
      }
    }
  }

  const processLine = (line) => {
    const maybeModel = line.includes('"turn_context"') || line.includes('"session_meta"');
    const maybeToken = line.includes('"token_count"');
    const maybeTitle = !title && line.includes('"user_message"');
    const maybeLifecycle =
      line.includes('"task_complete"') ||
      line.includes('"turn_aborted"') ||
      line.includes('"task_started"');
    if (!maybeModel && !maybeToken && !maybeTitle && !maybeLifecycle) return;

    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      return;
    }

    const evTs = entry.timestamp ? Date.parse(entry.timestamp) : NaN;
    if (!Number.isNaN(evTs) && entry.type === 'event_msg' && entry.payload?.type) {
      lastEventType = entry.payload.type;
      lastEventTs = Math.max(lastEventTs, evTs);
      if (lastEventType === 'task_complete') {
        lastCompletedAt = Math.max(lastCompletedAt, evTs);
      }
    }

    if (maybeModel) {
      const m = entry.payload?.model || entry.model;
      if (typeof m === 'string' && m.trim()) currentModel = m.trim();
    }

    if (maybeTitle && entry.payload?.type === 'user_message') {
      const msg = entry.payload?.message;
      if (typeof msg === 'string' && msg.trim()) title = truncateTitle(msg);
    }

    if (!maybeToken || entry.payload?.type !== 'token_count' || Number.isNaN(evTs)) return;

    if (entry.payload?.rate_limits && evTs >= latestRateLimitTs) {
      const rlObj = entry.payload.rate_limits;
      if (rlObj.primary || rlObj.secondary) {
        latestRateLimitTs = evTs;
        latestRateLimit = {
          updatedAt: new Date(evTs).toISOString(),
          planType: rlObj.plan_type || null,
          credits: rlObj.credits || null,
          primary: rlObj.primary || null,
          secondary: rlObj.secondary || null,
        };
      }
    }

    const info = entry.payload?.info;
    const lastUsage = info?.last_token_usage;
    const totalUsage = info?.total_token_usage;
    if (!lastUsage) return;

    const runningTotal = Number(totalUsage?.total_tokens);
    if (Number.isFinite(runningTotal) && runningTotal === prevTotalTokens) return;
    if (Number.isFinite(runningTotal)) prevTotalTokens = runningTotal;

    if (coveredFromMs > 0 && evTs < coveredFromMs) return;

    const rawInput = Number(lastUsage.input_tokens) || 0;
    const cachedInput = Number(lastUsage.cached_input_tokens) || 0;
    const cacheWriteTokens = Number(lastUsage.cache_write_input_tokens) || 0;
    const nonCachedInput = Math.max(0, rawInput - cachedInput - cacheWriteTokens);
    const outputTokens = Number(lastUsage.output_tokens) || 0;
    if (
      nonCachedInput === 0 &&
      cacheWriteTokens === 0 &&
      cachedInput === 0 &&
      outputTokens === 0
    ) {
      return;
    }

    convEvents.push({
      agent: 'codex',
      convId: `cx:${convId}`,
      ts: evTs,
      model: currentModel,
      inputTokens: nonCachedInput,
      cacheWriteTokens,
      cacheReadTokens: cachedInput,
      outputTokens,
    });
  };

  await streamCodexLines(file.path, startOffset, skipFirstPartial, processLine);

  const parsed = {
    convId: `cx:${convId}`,
    title: title || `Codex ${convId.slice(-10)}`,
    events: convEvents,
    lastEventType,
    lastEventTs,
    lastCompletedAt,
    latestRateLimit,
    latestRateLimitTs,
    lastModel: currentModel,
    prevTotalTokens,
    scannedUpToByte: file.size,
    coveredFromMs,
  };
  setCachedFile(file.path, file.mtimeMs, file.size, parsed);
  return parsed;
}
async function scanCodex(scanCutoffMs) {
  const codexRoot = process.env.CODEX_HOME_DIR || path.join(HOME, '.codex');
  const sessionsDir = path.join(codexRoot, 'sessions');
  const installed = fs.existsSync(codexRoot);
  const events = [];
  const conversations = [];
  let latestRateLimit = null;
  let latestRateLimitTs = 0;

  if (!fs.existsSync(sessionsDir)) {
    return { installed, events, conversations, officialRateLimits: null };
  }

  const now = Date.now();
  const files = findRecentFiles(sessionsDir, '.jsonl', scanCutoffMs, 6, Infinity);

  for (const file of files) {
    const parsed = await parseCodexFile(file, scanCutoffMs);
    if (parsed.latestRateLimit && parsed.latestRateLimitTs >= latestRateLimitTs) {
      latestRateLimitTs = parsed.latestRateLimitTs;
      latestRateLimit = parsed.latestRateLimit;
    }

    const filteredEvents =
      scanCutoffMs === null
        ? parsed.events
        : parsed.events.filter((e) => e.ts >= scanCutoffMs);
    for (const ev of filteredEvents) events.push(ev);

    const isFinished =
      parsed.lastEventType === 'task_complete' || parsed.lastEventType === 'turn_aborted';
    const isRunning =
      now - file.mtimeMs < 300_000 && Boolean(parsed.lastEventType) && !isFinished;

    if (filteredEvents.length > 0 || isRunning) {
      conversations.push({
        id: parsed.convId,
        agent: 'codex',
        title: parsed.title,
        events: filteredEvents,
        taskState: isRunning ? 'running' : 'idle',
        lastUpdatedAt: Math.max(file.mtimeMs, parsed.lastEventTs),
        lastCompletedAt: parsed.lastCompletedAt || (isFinished ? parsed.lastEventTs : 0),
      });
    }
  }

  if (!latestRateLimit && scanCutoffMs !== null) {
    const olderCutoff = now - 30 * 24 * 60 * 60 * 1000;
    const olderFiles = findRecentFiles(sessionsDir, '.jsonl', olderCutoff, 6, Infinity);
    for (const f of olderFiles.slice(0, 3)) {
      const parsed = await parseCodexFile(f, olderCutoff);
      if (parsed.latestRateLimit) {
        latestRateLimit = parsed.latestRateLimit;
        break;
      }
    }
  }

  return { installed, events, conversations, officialRateLimits: latestRateLimit };
}

/**
 * 3. Claude Code Local Session Scanner
 * Deduplicates streaming `message.id` updates to retain final `output_tokens`
 * and tracks `cache_creation_input_tokens` at 1.25x input rate.
 */
async function parseClaudeFile(file) {
  const cached = getCachedFile(file.path, file.mtimeMs, file.size);
  if (cached) return cached;

  let title = '';
  const msgEventMap = new Map();
  const convEvents = [];
  const convId = path.basename(file.path, '.jsonl');
  const projectSlug = path.basename(path.dirname(file.path));

  const rl = readline.createInterface({
    input: fs.createReadStream(file.path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line) continue;
    const needTitle = !title && line.includes('"type":"user"');
    const isAssistant = line.includes('"usage"') && line.includes('"input_tokens"');
    if (!needTitle && !isAssistant) continue;

    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }

    if (needTitle && entry.type === 'user') {
      const c = entry.message?.content;
      if (typeof c === 'string') title = truncateTitle(c);
      else if (Array.isArray(c)) {
        const tp = c.find((p) => p?.type === 'text' && p.text);
        if (tp) title = truncateTitle(tp.text);
      }
      continue;
    }

    if (!isAssistant || entry.type !== 'assistant') continue;
    const usage = entry.message?.usage;
    if (!usage) continue;

    const ts = entry.timestamp ? Date.parse(entry.timestamp) : NaN;
    if (Number.isNaN(ts)) continue;

    const inputTokens = Number(usage.input_tokens) || 0;
    const cacheWriteTokens = Number(usage.cache_creation_input_tokens) || 0;
    const cacheReadTokens = Number(usage.cache_read_input_tokens) || 0;
    const outputTokens = Number(usage.output_tokens) || 0;
    if (
      inputTokens === 0 &&
      cacheWriteTokens === 0 &&
      cacheReadTokens === 0 &&
      outputTokens === 0
    ) {
      continue;
    }

    const ev = {
      agent: 'claudeCode',
      convId: `cc:${convId}`,
      ts,
      model: entry.message?.model || 'claude',
      inputTokens,
      cacheWriteTokens,
      cacheReadTokens,
      outputTokens,
    };

    const msgId = entry.message?.id;
    if (msgId) {
      const prevIdx = msgEventMap.get(msgId);
      if (prevIdx !== undefined) {
        const prev = convEvents[prevIdx];
        if (ev.outputTokens >= prev.outputTokens) {
          convEvents[prevIdx] = ev;
        }
        continue;
      }
      msgEventMap.set(msgId, convEvents.length);
    }
    convEvents.push(ev);
  }

  const parsed = {
    convId: `cc:${convId}`,
    title: title || `Claude Code (${projectSlug.slice(-18)})`,
    events: convEvents,
  };
  setCachedFile(file.path, file.mtimeMs, file.size, parsed);
  return parsed;
}
async function scanClaudeCode(scanCutoffMs) {
  const claudeRoot = process.env.CLAUDE_HOME_DIR || path.join(HOME, '.claude');
  const projectsDir = path.join(claudeRoot, 'projects');
  const installed = fs.existsSync(claudeRoot);
  const events = [];
  const conversations = [];

  if (!fs.existsSync(projectsDir)) {
    return { installed, events, conversations };
  }

  const now = Date.now();
  const files = findRecentFiles(projectsDir, '.jsonl', scanCutoffMs, 4);

  for (const file of files) {
    const parsed = await parseClaudeFile(file);
    const filteredEvents =
      scanCutoffMs === null
        ? parsed.events
        : parsed.events.filter((e) => e.ts >= scanCutoffMs);
    for (const ev of filteredEvents) events.push(ev);

    if (filteredEvents.length > 0) {
      const lastEvTs = filteredEvents[filteredEvents.length - 1]?.ts || file.mtimeMs;
      const isRunning = now - file.mtimeMs < 90_000;
      conversations.push({
        id: parsed.convId,
        agent: 'claudeCode',
        title: parsed.title,
        events: filteredEvents,
        taskState: isRunning ? 'running' : 'idle',
        lastUpdatedAt: Math.max(file.mtimeMs, lastEvTs),
        lastCompletedAt: isRunning ? 0 : lastEvTs,
      });
    }
  }

  return { installed, events, conversations };
}

/**
 * 4. Gemini CLI (@google/gemini-cli) Local Session Scanner
 */
function hasGeminiCliBinary() {
  const candidates = [
    process.env.GEMINI_CLI_BIN,
    '/opt/homebrew/bin/gemini',
    '/usr/local/bin/gemini',
    path.join(HOME, '.local', 'bin', 'gemini'),
    path.join(HOME, '.bun', 'bin', 'gemini'),
    path.join(HOME, '.npm-global', 'bin', 'gemini'),
  ];
  for (const c of candidates) {
    if (!c) continue;
    try {
      fs.accessSync(c, fs.constants.X_OK);
      return true;
    } catch {
      // Try next
    }
  }
  try {
    const nvmRoot = path.join(HOME, '.nvm', 'versions', 'node');
    if (fs.existsSync(nvmRoot)) {
      for (const ver of fs.readdirSync(nvmRoot)) {
        const cand = path.join(nvmRoot, ver, 'bin', 'gemini');
        try {
          fs.accessSync(cand, fs.constants.X_OK);
          return true;
        } catch {
          // Try next
        }
      }
    }
  } catch {
    // Ignore
  }
  return false;
}
async function scanGeminiCli(scanCutoffMs) {
  const tmpDir = process.env.GEMINI_CLI_TMP_DIR || path.join(HOME, '.gemini', 'tmp');
  const binaryInstalled = hasGeminiCliBinary();
  const hasTmpDir = fs.existsSync(tmpDir);
  const installed = binaryInstalled || hasTmpDir;
  const events = [];
  const conversations = [];

  if (!hasTmpDir) {
    return { installed, binaryInstalled, events, conversations };
  }

  const now = Date.now();
  const files = findRecentFiles(tmpDir, '.json', scanCutoffMs, 4).filter((f) =>
    path.basename(f.path).startsWith('session-')
  );

  for (const file of files) {
    let parsed = getCachedFile(file.path, file.mtimeMs, file.size);
    if (!parsed) {
      let json;
      try {
        json = JSON.parse(fs.readFileSync(file.path, 'utf8'));
      } catch {
        continue;
      }
      if (!Array.isArray(json.messages)) continue;
      let title = '';
      const convEvents = [];
      const convId = json.sessionId || path.basename(file.path, '.json');
      for (const msg of json.messages) {
        if (!title && msg.type === 'user' && typeof msg.content === 'string') {
          title = truncateTitle(msg.content);
        }
        if (msg.type !== 'gemini' || !msg.tokens) continue;
        const ts = msg.timestamp ? Date.parse(msg.timestamp) : NaN;
        if (Number.isNaN(ts)) continue;
        const rawInput = Number(msg.tokens.input) || 0;
        const cached = Number(msg.tokens.cached) || 0;
        const toolTok = Number(msg.tokens.tool) || 0;
        const inputTokens = Math.max(0, rawInput - cached) + toolTok;
        const outputTokens =
          (Number(msg.tokens.output) || 0) + (Number(msg.tokens.thoughts) || 0);
        if (inputTokens === 0 && cached === 0 && outputTokens === 0) continue;
        convEvents.push({
          agent: 'geminiCli',
          convId: `gc:${convId}`,
          ts,
          model: msg.model || 'gemini-cli',
          inputTokens,
          cacheReadTokens: cached,
          outputTokens,
        });
      }
      parsed = {
        convId: `gc:${convId}`,
        title: title || `Gemini CLI ${convId.slice(0, 8)}`,
        events: convEvents,
      };
      setCachedFile(file.path, file.mtimeMs, file.size, parsed);
    }

    const filteredEvents =
      scanCutoffMs === null
        ? parsed.events
        : parsed.events.filter((e) => e.ts >= scanCutoffMs);
    for (const ev of filteredEvents) events.push(ev);

    if (filteredEvents.length > 0) {
      const lastEvTs = filteredEvents[filteredEvents.length - 1]?.ts || file.mtimeMs;
      const isRunning = now - file.mtimeMs < 60_000;
      conversations.push({
        id: parsed.convId,
        agent: 'geminiCli',
        title: parsed.title,
        events: filteredEvents,
        taskState: isRunning ? 'running' : 'idle',
        lastUpdatedAt: Math.max(file.mtimeMs, lastEvTs),
        lastCompletedAt: isRunning ? 0 : lastEvTs,
      });
    }
  }

  return { installed, binaryInstalled, events, conversations };
}

/**
 * 5. Grok CLI (Grok Build) Local Session Scanner
 * Supports explicit token usage events as well as ACP `streamStartMs` delta reconstruction.
 */
async function parseGrokUpdatesFile(file, summaryMeta) {
  const cached = getCachedFile(file.path, file.mtimeMs, file.size);
  if (cached) return cached;

  const convId = path.basename(path.dirname(file.path));
  let title = summaryMeta?.title || '';
  let currentModel = summaryMeta?.model || 'grok';
  let lastTs = 0;
  let lastCompletedAt = 0;
  const explicitEvents = [];
  const streamOrder = [];
  const streamMap = new Map();

  const rl = readline.createInterface({
    input: fs.createReadStream(file.path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line) continue;
    const maybeAcp =
      line.includes('totalTokens') ||
      line.includes('modelId') ||
      line.includes('user_message_chunk');
    const maybeLegacy =
      line.includes('"usage"') ||
      line.includes('token_usage') ||
      line.includes('turn_completed') ||
      line.includes('input_tokens');
    const maybeTitle = !title && (line.includes('"user"') || line.includes('user_message'));
    if (!maybeAcp && !maybeLegacy && !maybeTitle) continue;

    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }

    const meta = entry.params?._meta || null;
    const upd = entry.params?.update || null;

    const rawTs =
      meta?.agentTimestampMs || entry.timestamp || entry.created_at || entry.ts;
    const ts =
      typeof rawTs === 'number'
        ? rawTs < 1e12
          ? rawTs * 1000
          : rawTs
        : rawTs
          ? Date.parse(rawTs)
          : file.mtimeMs;
    if (Number.isFinite(ts)) lastTs = Math.max(lastTs, ts);

    const detectedModel =
      upd?._meta?.modelId || entry.model || entry.model_id || entry.payload?.model;
    if (detectedModel) {
      currentModel = String(detectedModel);
    }

    if (!title) {
      if (upd?.sessionUpdate === 'user_message_chunk' && typeof upd.content?.text === 'string') {
        title = truncateTitle(upd.content.text);
      } else if (entry.role === 'user' || entry.type === 'user_message') {
        const txt =
          typeof entry.content === 'string'
            ? entry.content
            : typeof entry.message === 'string'
              ? entry.message
              : '';
        if (txt) title = truncateTitle(txt);
      }
    }

    const u =
      entry.usage ||
      entry.token_usage ||
      entry.payload?.usage ||
      entry.payload?.token_usage ||
      entry.turn_completed?.usage ||
      null;
    if (u && typeof u === 'object') {
      const rawIn = Number(u.input_tokens ?? u.prompt_tokens) || 0;
      const cachedIn =
        Number(u.cached_input_tokens ?? u.cache_read_tokens ?? u.cached_tokens) || 0;
      const nonCachedIn = Math.max(0, rawIn >= cachedIn ? rawIn - cachedIn : rawIn);
      const outTok =
        (Number(u.output_tokens ?? u.completion_tokens) || 0) +
        (Number(u.reasoning_tokens) || 0);
      if (nonCachedIn > 0 || cachedIn > 0 || outTok > 0) {
        if (Number.isFinite(ts)) lastCompletedAt = Math.max(lastCompletedAt, ts);
        explicitEvents.push({
          agent: 'grok',
          convId: `gk:${convId}`,
          ts: Number.isFinite(ts) ? ts : file.mtimeMs,
          model: currentModel,
          inputTokens: nonCachedIn,
          cacheReadTokens: cachedIn,
          outputTokens: outTok,
        });
      }
      continue;
    }

    const tot = Number(meta?.totalTokens);
    if (Number.isFinite(tot) && tot > 0) {
      const updateType = String(meta?.updateType || upd?.sessionUpdate || '');
      const isModelChunk =
        updateType === 'AgentThoughtChunk' ||
        updateType === 'AgentMessageChunk' ||
        updateType === 'ToolCall' ||
        upd?.sessionUpdate === 'agent_thought_chunk' ||
        upd?.sessionUpdate === 'agent_message_chunk' ||
        upd?.sessionUpdate === 'tool_call';

      if (!isModelChunk) continue;

      const streamKey = String(meta?.streamStartMs || meta?.turnStartMs || Math.floor(ts / 1000));
      let st = streamMap.get(streamKey);
      if (!st) {
        st = {
          ts: Number.isFinite(ts) ? ts : file.mtimeMs,
          model: currentModel,
          firstTokens: tot,
          lastModelTokens: tot,
          outChars: 0,
        };
        streamMap.set(streamKey, st);
        streamOrder.push(st);
      } else {
        st.ts = Math.max(st.ts, Number.isFinite(ts) ? ts : st.ts);
        st.model = currentModel;
        st.lastModelTokens = Math.max(st.lastModelTokens, tot);
      }

      if (typeof upd?.content?.text === 'string') {
        st.outChars += upd.content.text.length;
      }
      if (Number.isFinite(ts)) lastCompletedAt = Math.max(lastCompletedAt, ts);
    }
  }

  let convEvents = explicitEvents;
  if (convEvents.length === 0 && streamOrder.length > 0) {
    convEvents = [];
    let prevModelEnd = 0;

    for (const st of streamOrder) {
      let inputTokens = 0;
      let cacheReadTokens = 0;
      let outputTokens = 0;

      if (prevModelEnd === 0) {
        const estOut = Math.min(
          Math.floor(st.lastModelTokens * 0.25),
          Math.max(0, Math.ceil(st.outChars / 4))
        );
        outputTokens = estOut;
        inputTokens = Math.max(0, st.lastModelTokens - outputTokens);
      } else if (st.firstTokens >= prevModelEnd) {
        cacheReadTokens = prevModelEnd;
        inputTokens = st.firstTokens - prevModelEnd;
        outputTokens = Math.max(0, st.lastModelTokens - st.firstTokens);
        if (outputTokens === 0 && st.outChars > 0) {
          outputTokens = Math.ceil(st.outChars / 4);
        }
      } else {
        cacheReadTokens = 0;
        inputTokens = st.firstTokens;
        outputTokens = Math.max(0, st.lastModelTokens - st.firstTokens);
      }

      prevModelEnd = Math.max(prevModelEnd, st.lastModelTokens);
      if (inputTokens === 0 && cacheReadTokens === 0 && outputTokens === 0) continue;

      convEvents.push({
        agent: 'grok',
        convId: `gk:${convId}`,
        ts: st.ts,
        model: st.model,
        inputTokens,
        cacheReadTokens,
        outputTokens,
      });
    }
  }

  const parsed = {
    convId: `gk:${convId}`,
    title: title || `Grok ${convId.slice(0, 8)}`,
    events: convEvents,
    lastTs: lastTs || file.mtimeMs,
    lastCompletedAt: lastCompletedAt || file.mtimeMs,
  };
  setCachedFile(file.path, file.mtimeMs, file.size, parsed);
  return parsed;
}
async function scanGrok(scanCutoffMs) {
  const grokRoot = process.env.GROK_HOME || path.join(HOME, '.grok');
  const sessionsDir = path.join(grokRoot, 'sessions');
  const installed = fs.existsSync(grokRoot);
  const events = [];
  const conversations = [];

  if (!installed || !fs.existsSync(sessionsDir)) {
    return { installed, events, conversations };
  }

  const now = Date.now();
  const updateFiles = findRecentFiles(sessionsDir, 'updates.jsonl', scanCutoffMs, 5);

  for (const file of updateFiles) {
    let summaryMeta = null;
    try {
      const sumPath = path.join(path.dirname(file.path), 'summary.json');
      if (fs.existsSync(sumPath)) {
        const s = JSON.parse(fs.readFileSync(sumPath, 'utf8'));
        summaryMeta = {
          title: truncateTitle(s.generated_title || s.session_summary || ''),
          model: s.current_model_id || 'grok',
        };
      }
    } catch {
      // Ignore missing summary
    }

    const parsed = await parseGrokUpdatesFile(file, summaryMeta);
    const filteredEvents =
      scanCutoffMs === null
        ? parsed.events
        : parsed.events.filter((e) => e.ts >= scanCutoffMs);
    for (const ev of filteredEvents) events.push(ev);

    if (filteredEvents.length > 0) {
      const isRunning = now - file.mtimeMs < 90_000;
      conversations.push({
        id: parsed.convId,
        agent: 'grok',
        title: parsed.title,
        events: filteredEvents,
        taskState: isRunning ? 'running' : 'idle',
        lastUpdatedAt: Math.max(file.mtimeMs, parsed.lastTs),
        lastCompletedAt: isRunning ? 0 : parsed.lastCompletedAt,
      });
    }
  }

  return { installed, events, conversations };
}

exports.scanAntigravity = scanAntigravity;
exports.scanCodex = scanCodex;
exports.scanClaudeCode = scanClaudeCode;
exports.scanGeminiCli = scanGeminiCli;
exports.scanGrok = scanGrok;
exports.flushScanCache = flushScanCache;

  },
  "./usage.mjs": function(module, exports, __require) {
const { loadConfig, saveConfig, getSettingsFilePath, DEFAULT_CONFIG, TOKEN_WEIGHTS } = __require("./config.mjs");
const { scanAntigravity, scanCodex, scanClaudeCode, scanGeminiCli, scanGrok, flushScanCache } = __require("./scanners.mjs");
const { getOfficialAntigravityQuota } = __require("./agy-quota.mjs");
const { getOfficialGrokQuota } = __require("./grok-quota.mjs");
const { buildDemoTelemetry } = __require("./demo-data.mjs");
const { CURRENCIES, calculateTokenCost, convertUsd, formatCurrencyValue, getCatalogRates, getCurrencyInfo, roundUsd } = __require("./pricing.mjs");
const MAX_CONVERSATIONS_IN_RANKING = 14;
const DEFAULT_RANGE = '24h';

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const RANGE_MS = {
  '5h': FIVE_HOURS_MS,
  '24h': 24 * 60 * 60 * 1000,
  '7d': SEVEN_DAYS_MS,
  '30d': 30 * 24 * 60 * 60 * 1000,
  all: null,
};
const AGENT_META = {
  antigravity: { id: 'antigravity', name: 'Antigravity', short: 'AG', color: '#38BDF8' },
  codex: { id: 'codex', name: 'OpenAI Codex', short: 'Codex', color: '#10B981' },
  claudeCode: { id: 'claudeCode', name: 'Claude Code', short: 'CC', color: '#FB923C' },
  geminiCli: { id: 'geminiCli', name: 'Gemini CLI', short: 'G-CLI', color: '#2DD4BF' },
  grok: { id: 'grok', name: 'Grok CLI', short: 'Grok', color: '#F43F5E' },
};
function formatModelName(rawModel) {
  if (!rawModel || typeof rawModel !== 'string') return 'Unknown Model';
  const normalized = rawModel.replace(/-(\d+)-(\d+)(?=-|$)/g, '-$1.$2');
  return normalized
    .split('-')
    .map((part) => {
      if (/^\d+(\.\d+)?$/.test(part)) return part;
      if (part.toLowerCase() === 'gpt') return 'GPT';
      if (part.toLowerCase() === 'cli') return 'CLI';
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function classifyAntigravityPool(rawModel) {
  if (!rawModel || typeof rawModel !== 'string' || rawModel === 'unknown') {
    return null;
  }
  return rawModel.toLowerCase().includes('gemini')
    ? 'antigravityGemini'
    : 'antigravityClaude';
}

function computeEventUnits(ev, countMode) {
  const freshIn = (ev.inputTokens || 0) + (ev.cacheWriteTokens || 0);
  if (countMode === 'total') {
    return freshIn + ev.cacheReadTokens + ev.outputTokens;
  }
  if (countMode === 'non_cache') {
    return freshIn + ev.outputTokens;
  }
  return (
    freshIn * TOKEN_WEIGHTS.input +
    ev.cacheReadTokens * TOKEN_WEIGHTS.cacheRead +
    ev.outputTokens * TOKEN_WEIGHTS.output
  );
}

function getBucketKey(date, useHourly) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  if (useHourly) {
    const h = String(date.getHours()).padStart(2, '0');
    return `${m}/${d} ${h}:00`;
  }
  return `${y}-${m}-${d}`;
}

function statusFromPct(remainingPercent) {
  if (remainingPercent <= 15) return 'danger';
  if (remainingPercent <= 40) return 'warning';
  return 'ok';
}

function extractActiveCycle(events, windowMs, now) {
  if (!events || events.length === 0) {
    return { cycleStart: null, refreshAt: null, events: [] };
  }
  const sorted = [...events].sort((a, b) => a.ts - b.ts);
  let cycleStart = null;
  let cycleEvents = [];

  for (const ev of sorted) {
    if (cycleStart === null || ev.ts >= cycleStart + windowMs) {
      cycleStart = ev.ts;
      cycleEvents = [ev];
    } else {
      cycleEvents.push(ev);
    }
  }

  if (cycleStart === null || now >= cycleStart + windowMs) {
    return { cycleStart: null, refreshAt: null, events: [] };
  }
  return {
    cycleStart,
    refreshAt: cycleStart + windowMs,
    events: cycleEvents,
  };
}

function buildEstimatedWindow(allEvents, windowMs, limitM, anchor, countMode, now) {
  const cycle = extractActiveCycle(allEvents, windowMs, now);
  const events = cycle.events;
  const limitUnits = Math.round(limitM * 1_000_000);
  let calls = 0;
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let weightedUnits = 0;

  for (const ev of events) {
    calls += 1;
    inputTokens += ev.inputTokens + (ev.cacheWriteTokens || 0);
    cacheReadTokens += ev.cacheReadTokens;
    outputTokens += ev.outputTokens;
    weightedUnits += computeEventUnits(ev, 'weighted');
  }

  const totalTokens = inputTokens + cacheReadTokens + outputTokens;
  const nonCacheTokens = inputTokens + outputTokens;
  const usedUnits =
    countMode === 'total'
      ? totalTokens
      : countMode === 'non_cache'
        ? nonCacheTokens
        : Math.round(weightedUnits);

  const oldestTs = cycle.cycleStart;
  const refreshAtMs = cycle.refreshAt;
  const refreshAt = refreshAtMs !== null ? new Date(refreshAtMs).toISOString() : null;
  const refreshInMs = refreshAtMs !== null ? Math.max(0, refreshAtMs - now) : null;

  let isCalibratedActive = false;
  let remainingPercent;
  let usedPercent;

  if (anchor && anchor.countMode === countMode) {
    const anchorRefreshMs = anchor.refreshAt ? Date.parse(anchor.refreshAt) : null;
    const anchorCalMs = Date.parse(anchor.calibratedAt);
    const notExpired =
      anchorRefreshMs !== null
        ? now < anchorRefreshMs
        : Number.isFinite(anchorCalMs) && now - anchorCalMs < windowMs;

    if (notExpired) {
      isCalibratedActive = true;
      const deltaUnits = Math.max(0, usedUnits - anchor.usedAtCalibration);
      const deltaPct = limitUnits > 0 ? (deltaUnits / limitUnits) * 100 : 0;
      remainingPercent = Math.max(
        0,
        Math.min(100, Math.round((anchor.officialRemainingPct - deltaPct) * 10) / 10)
      );
      usedPercent = Math.max(
        0,
        Math.min(100, Math.round((100 - remainingPercent) * 10) / 10)
      );
    }
  }

  if (!isCalibratedActive) {
    const rawUsedPct = limitUnits > 0 ? (usedUnits / limitUnits) * 100 : 0;
    usedPercent = Math.min(100, Math.round(rawUsedPct * 10) / 10);
    remainingPercent = Math.max(0, Math.round((100 - usedPercent) * 10) / 10);
  }

  return {
    windowMs,
    calls,
    inputTokens,
    cacheReadTokens,
    outputTokens,
    totalTokens,
    nonCacheTokens,
    weightedUnits: Math.round(weightedUnits),
    usedUnits,
    limitUnits,
    limitM,
    usedPercent,
    remainingPercent,
    isHitLimit: remainingPercent <= 0,
    isCalibrated: isCalibratedActive,
    isOfficial: false,
    status: statusFromPct(remainingPercent),
    oldestEventAt: oldestTs !== null ? new Date(oldestTs).toISOString() : null,
    refreshAt,
    refreshInMs,
  };
}

function parseCodexOfficialWindow(slot, now) {
  if (!slot || typeof slot !== 'object') return null;
  const resetMs = Number.isFinite(Number(slot.resets_at))
    ? Number(slot.resets_at) * 1000
    : null;
  const expired = resetMs !== null && now >= resetMs;
  const usedPercent = expired
    ? 0
    : Math.max(0, Math.min(100, Number(slot.used_percent) || 0));
  const remainingPercent = Math.max(0, Math.round((100 - usedPercent) * 10) / 10);
  const windowMinutes = Number(slot.window_minutes) || 0;

  return {
    windowMinutes,
    label:
      windowMinutes >= 1440
        ? `Weekly quota (${Math.round(windowMinutes / 1440)}d)`
        : windowMinutes >= 60
          ? `${Math.round(windowMinutes / 60)}h rolling quota`
          : 'Live quota',
    usedPercent,
    remainingPercent,
    isHitLimit: remainingPercent <= 0,
    isOfficial: true,
    status: statusFromPct(remainingPercent),
    refreshAt: !expired && resetMs ? new Date(resetMs).toISOString() : null,
    refreshInMs: !expired && resetMs ? Math.max(0, resetMs - now) : null,
  };
}

function applyOfficialAntigravityBucket(estimatedWin, officialBucket, now) {
  if (!officialBucket || typeof officialBucket !== 'object') {
    return estimatedWin;
  }
  const resetMs = officialBucket.resetTime ? Date.parse(officialBucket.resetTime) : null;
  const expired = resetMs !== null && Number.isFinite(resetMs) && now >= resetMs;
  const remainingPercent = expired
    ? 100
    : Math.max(0, Math.min(100, Math.round(officialBucket.remainingFraction * 1000) / 10));
  const usedPercent = Math.max(
    0,
    Math.min(100, Math.round((100 - remainingPercent) * 10) / 10)
  );

  return {
    ...estimatedWin,
    usedPercent,
    remainingPercent,
    isHitLimit: remainingPercent <= 0,
    isCalibrated: false,
    isOfficial: true,
    status: statusFromPct(remainingPercent),
    refreshAt: !expired && resetMs ? new Date(resetMs).toISOString() : null,
    refreshInMs: !expired && resetMs ? Math.max(0, resetMs - now) : null,
    officialDescription: officialBucket.description || null,
  };
}
async function collectUsageStats(
  range = DEFAULT_RANGE,
  agentFilter = 'all',
  overrideConfig = null,
  options = {}
) {
  const validRange = Object.prototype.hasOwnProperty.call(RANGE_MS, range)
    ? range
    : DEFAULT_RANGE;
  const config = overrideConfig || loadConfig();
  const useDemo =
    options?.demo !== undefined && options?.demo !== null
      ? Boolean(options.demo)
      : Boolean(config.demoMode);

  const now = Date.now();
  const rangeCutoffMs = RANGE_MS[validRange] ? now - RANGE_MS[validRange] : null;
  const cutoff5hMs = now - FIVE_HOURS_MS;
  const cutoff7dMs = now - SEVEN_DAYS_MS;

  const scanCutoffMs =
    rangeCutoffMs === null ? null : Math.min(rangeCutoffMs, cutoff7dMs);
  const codexCutoffMs =
    rangeCutoffMs === null ? null : Math.min(rangeCutoffMs, cutoff5hMs);
  const useHourly = validRange === '5h' || validRange === '24h';

  let agRes, cxRes, ccRes, gcRes, gkRes, agyOfficial, grokOfficial;

  if (useDemo) {
    const demo = buildDemoTelemetry(now, scanCutoffMs);
    agRes = demo.agRes;
    cxRes = demo.cxRes;
    ccRes = demo.ccRes;
    gcRes = demo.gcRes;
    gkRes = demo.gkRes;
    agyOfficial = demo.agyOfficial;
    grokOfficial = demo.grokOfficial;
  } else {
    [agRes, cxRes, ccRes, gcRes, gkRes, agyOfficial, grokOfficial] = await Promise.all([
      scanAntigravity(scanCutoffMs),
      scanCodex(codexCutoffMs),
      scanClaudeCode(scanCutoffMs),
      scanGeminiCli(scanCutoffMs),
      scanGrok(scanCutoffMs),
      getOfficialAntigravityQuota({ force: Boolean(options?.force) }),
      getOfficialGrokQuota({ force: Boolean(options?.force) }),
    ]);
    flushScanCache();
  }

  const rawByAgent = {
    antigravity: agRes,
    codex: cxRes,
    claudeCode: ccRes,
    geminiCli: gcRes,
    grok: gkRes,
  };

  const agGemini7d = [];
  const agClaude7d = [];

  for (const ev of agRes.events) {
    if (ev.ts < cutoff7dMs) continue;
    const pool = classifyAntigravityPool(ev.model);
    if (pool === 'antigravityGemini') {
      agGemini7d.push(ev);
    } else if (pool === 'antigravityClaude') {
      agClaude7d.push(ev);
    }
  }

  const cc7d = ccRes.events.filter((e) => e.ts >= cutoff7dMs);

  const pools = config.pools;
  const officialBuckets =
    agyOfficial?.state === 'live' ? agyOfficial?.data?.buckets : null;
  const agHasOfficial = Boolean(officialBuckets);
  const agEffectiveInstalled = agRes.installed || agHasOfficial;

  const agGeminiQuota = {
    window5h: applyOfficialAntigravityBucket(
      buildEstimatedWindow(
        agGemini7d,
        FIVE_HOURS_MS,
        pools.antigravityGemini.limit5hM,
        pools.antigravityGemini.anchor5h,
        config.countMode,
        now
      ),
      officialBuckets?.gemini5h,
      now
    ),
    window7d: applyOfficialAntigravityBucket(
      buildEstimatedWindow(
        agGemini7d,
        SEVEN_DAYS_MS,
        pools.antigravityGemini.limit7dM,
        pools.antigravityGemini.anchor7d,
        config.countMode,
        now
      ),
      officialBuckets?.gemini7d,
      now
    ),
  };

  const agClaudeQuota = {
    window5h: applyOfficialAntigravityBucket(
      buildEstimatedWindow(
        agClaude7d,
        FIVE_HOURS_MS,
        pools.antigravityClaude.limit5hM,
        pools.antigravityClaude.anchor5h,
        config.countMode,
        now
      ),
      officialBuckets?.claude5h,
      now
    ),
    window7d: applyOfficialAntigravityBucket(
      buildEstimatedWindow(
        agClaude7d,
        SEVEN_DAYS_MS,
        pools.antigravityClaude.limit7dM,
        pools.antigravityClaude.anchor7d,
        config.countMode,
        now
      ),
      officialBuckets?.claude7d,
      now
    ),
  };

  const claudeCodeQuota = {
    window5h: buildEstimatedWindow(
      cc7d,
      FIVE_HOURS_MS,
      pools.claudeCode.limit5hM,
      pools.claudeCode.anchor5h,
      config.countMode,
      now
    ),
    window7d: buildEstimatedWindow(
      cc7d,
      SEVEN_DAYS_MS,
      pools.claudeCode.limit7dM,
      pools.claudeCode.anchor7d,
      config.countMode,
      now
    ),
  };

  const codexPrimary = parseCodexOfficialWindow(cxRes.officialRateLimits?.primary, now);
  const codexSecondary = parseCodexOfficialWindow(
    cxRes.officialRateLimits?.secondary,
    now
  );
  const codexQuota = {
    hasOfficial: Boolean(codexPrimary || codexSecondary),
    updatedAt: cxRes.officialRateLimits?.updatedAt || null,
    planType: cxRes.officialRateLimits?.planType || null,
    creditsBalance: cxRes.officialRateLimits?.credits?.balance
      ? Math.round(Number(cxRes.officialRateLimits.credits.balance) * 100) / 100
      : null,
    primary: codexPrimary,
    secondary: codexSecondary,
    calls5h: cxRes.events.filter((e) => e.ts >= cutoff5hMs).length,
    calls7d: cxRes.events.filter((e) => e.ts >= cutoff7dMs).length,
    tokens7d: cxRes.events
      .filter((e) => e.ts >= cutoff7dMs)
      .reduce(
        (acc, e) =>
          acc +
          e.inputTokens +
          (e.cacheWriteTokens || 0) +
          e.cacheReadTokens +
          e.outputTokens,
        0
      ),
  };

  const pills = [];
  const menuParts = [];

  if (config.enabledAgents.antigravity && agEffectiveInstalled) {
    const noV2Logs =
      !agHasOfficial &&
      (agRes.brainFolderCount || 0) > 0 &&
      (agRes.transcriptCount || 0) === 0;
    const g5 = agGeminiQuota.window5h;
    const g7 = agGeminiQuota.window7d;
    pills.push({
      id: 'ag-gemini',
      agent: 'antigravity',
      short: 'AG·G',
      name: 'Antigravity · Gemini',
      color: '#38BDF8',
      pct: Math.round(g5.remainingPercent),
      secondaryPct: Math.round(g7.remainingPercent),
      primaryLabel: '5h',
      secondaryLabel: '7d',
      status: noV2Logs ? 'warning' : g5.status,
      isOfficial: Boolean(g5.isOfficial),
      isCalibrated: Boolean(g5.isCalibrated),
      noV2Logs,
      refreshInMs: g5.refreshInMs,
      refreshAt: g5.refreshAt,
      weeklyRefreshInMs: g7.refreshInMs,
      calls5h: g5.calls,
    });
    menuParts.push(noV2Logs ? 'G:--' : `G:${Math.round(g5.remainingPercent)}%`);

    const c5 = agClaudeQuota.window5h;
    const c7 = agClaudeQuota.window7d;
    pills.push({
      id: 'ag-claude',
      agent: 'antigravity',
      short: 'AG·C',
      name: 'Antigravity · Claude/GPT',
      color: '#F59E0B',
      pct: Math.round(c5.remainingPercent),
      secondaryPct: Math.round(c7.remainingPercent),
      primaryLabel: '5h',
      secondaryLabel: '7d',
      status: noV2Logs ? 'warning' : c5.status,
      isOfficial: Boolean(c5.isOfficial),
      isCalibrated: Boolean(c5.isCalibrated),
      noV2Logs,
      refreshInMs: c5.refreshInMs,
      refreshAt: c5.refreshAt,
      weeklyRefreshInMs: c7.refreshInMs,
      calls5h: c5.calls,
    });
    menuParts.push(noV2Logs ? 'C:--' : `C:${Math.round(c5.remainingPercent)}%`);
  }

  if (config.enabledAgents.codex && cxRes.installed && codexQuota.hasOfficial) {
    const mainWin = codexQuota.primary || codexQuota.secondary;
    const subWin =
      codexQuota.primary && codexQuota.secondary ? codexQuota.secondary : null;
    pills.push({
      id: 'codex',
      agent: 'codex',
      short: 'CDX',
      name: 'OpenAI Codex',
      color: '#10B981',
      pct: Math.round(mainWin.remainingPercent),
      secondaryPct: subWin ? Math.round(subWin.remainingPercent) : null,
      primaryLabel: mainWin.windowMinutes >= 1440 ? '7d' : '5h',
      secondaryLabel: subWin ? (subWin.windowMinutes >= 1440 ? '7d' : '5h') : null,
      status: mainWin.status,
      isOfficial: true,
      isCalibrated: false,
      refreshInMs: mainWin.refreshInMs,
      refreshAt: mainWin.refreshAt,
      weeklyRefreshInMs: subWin?.refreshInMs ?? null,
      calls5h: codexQuota.calls5h,
    });
    menuParts.push(`X:${Math.round(mainWin.remainingPercent)}%`);
  }

  if (
    config.enabledAgents.claudeCode &&
    ccRes.installed &&
    (claudeCodeQuota.window7d.calls > 0 || claudeCodeQuota.window7d.isCalibrated)
  ) {
    const cc5 = claudeCodeQuota.window5h;
    const cc7 = claudeCodeQuota.window7d;
    pills.push({
      id: 'claudeCode',
      agent: 'claudeCode',
      short: 'CC',
      name: 'Claude Code',
      color: '#FB923C',
      pct: Math.round(cc5.remainingPercent),
      secondaryPct: Math.round(cc7.remainingPercent),
      primaryLabel: '5h',
      secondaryLabel: '7d',
      status: cc5.status,
      isOfficial: false,
      isCalibrated: Boolean(cc5.isCalibrated),
      refreshInMs: cc5.refreshInMs,
      refreshAt: cc5.refreshAt,
      weeklyRefreshInMs: cc7.refreshInMs,
      calls5h: cc5.calls,
    });
    menuParts.push(`CC:${Math.round(cc5.remainingPercent)}%`);
  }

  const grokOfficialLive = Boolean(grokOfficial?.state === 'live' && grokOfficial?.data);
  const grokResetMs =
    grokOfficialLive && grokOfficial.data.resetTime
      ? Date.parse(grokOfficial.data.resetTime)
      : null;
  const grokExpired =
    grokResetMs !== null && Number.isFinite(grokResetMs) && now >= grokResetMs;
  const grokQuota = {
    hasOfficial: grokOfficialLive,
    updatedAt: grokOfficial?.updatedAt || null,
    planType: grokOfficial?.data?.planType || null,
    remainingPercent: grokOfficialLive
      ? grokExpired
        ? 100
        : grokOfficial.data.remainingPercent
      : null,
    status: grokOfficialLive
      ? statusFromPct(grokExpired ? 100 : grokOfficial.data.remainingPercent)
      : 'ok',
    refreshAt:
      grokOfficialLive && !grokExpired && grokResetMs
        ? new Date(grokResetMs).toISOString()
        : null,
    refreshInMs:
      grokOfficialLive && !grokExpired && grokResetMs
        ? Math.max(0, grokResetMs - now)
        : null,
    calls5h: gkRes.events.filter((e) => e.ts >= cutoff5hMs).length,
    calls7d: gkRes.events.filter((e) => e.ts >= cutoff7dMs).length,
    tokens7d: gkRes.events
      .filter((e) => e.ts >= cutoff7dMs)
      .reduce((acc, e) => acc + e.inputTokens + e.cacheReadTokens + e.outputTokens, 0),
  };

  if (config.enabledAgents.grok && (gkRes.installed || grokOfficialLive) && grokOfficialLive) {
    pills.push({
      id: 'grok',
      agent: 'grok',
      short: 'GRK',
      name: 'Grok CLI',
      color: '#F43F5E',
      pct: Math.round(grokQuota.remainingPercent),
      secondaryPct: null,
      primaryLabel: '7d',
      secondaryLabel: null,
      status: grokQuota.status,
      isOfficial: true,
      isCalibrated: false,
      refreshInMs: grokQuota.refreshInMs,
      refreshAt: grokQuota.refreshAt,
      weeklyRefreshInMs: null,
      calls5h: grokQuota.calls5h,
    });
    menuParts.push(`GK:${Math.round(grokQuota.remainingPercent)}%`);
  }

  const agents = Object.keys(AGENT_META).map((id) => {
    const res = rawByAgent[id];
    const inRange = res.events.filter(
      (e) => rangeCutoffMs === null || e.ts >= rangeCutoffMs
    );
    let inp = 0;
    let cac = 0;
    let out = 0;
    let costUsd = 0;
    let inputCostUsd = 0;
    let cacheCostUsd = 0;
    let outputCostUsd = 0;
    let cacheSavedUsd = 0;
    for (const e of inRange) {
      const cw = e.cacheWriteTokens || 0;
      inp += e.inputTokens + cw;
      cac += e.cacheReadTokens;
      out += e.outputTokens;
      const c = calculateTokenCost(
        e.model,
        e.inputTokens,
        e.cacheReadTokens,
        e.outputTokens,
        id,
        cw
      );
      costUsd += c.totalCostUsd;
      inputCostUsd += c.inputCostUsd;
      cacheCostUsd += c.cacheCostUsd;
      outputCostUsd += c.outputCostUsd;
      cacheSavedUsd += c.cacheSavedUsd;
    }
    return {
      ...AGENT_META[id],
      installed:
        id === 'antigravity'
          ? agEffectiveInstalled
          : id === 'grok'
            ? Boolean(res.installed || grokOfficial?.installed)
            : res.installed,
      binaryInstalled: id === 'geminiCli' ? Boolean(res.binaryInstalled) : undefined,
      enabled: Boolean(config.enabledAgents[id]),
      calls: inRange.length,
      inputTokens: inp,
      cacheReadTokens: cac,
      outputTokens: out,
      totalTokens: inp + cac + out,
      costUsd: roundUsd(costUsd, 4),
      inputCostUsd: roundUsd(inputCostUsd, 4),
      cacheCostUsd: roundUsd(cacheCostUsd, 4),
      outputCostUsd: roundUsd(outputCostUsd, 4),
      cacheSavedUsd: roundUsd(cacheSavedUsd, 4),
    };
  });

  // 6 distinct platform cards (splitting Antigravity into Gemini vs Claude/3P pools)
  const platformDefs = [
    {
      id: 'ag-gemini',
      agentId: 'antigravity',
      name: 'Antigravity · Gemini',
      short: 'AG·GEMINI',
      color: '#38BDF8',
    },
    {
      id: 'ag-claude',
      agentId: 'antigravity',
      name: 'Antigravity · Claude/GPT',
      short: 'AG·CLAUDE',
      color: '#F59E0B',
    },
    {
      id: 'codex',
      agentId: 'codex',
      name: 'OpenAI Codex',
      short: 'CODEX',
      color: '#10B981',
    },
    {
      id: 'claudeCode',
      agentId: 'claudeCode',
      name: 'Claude Code',
      short: 'CLAUDE CLI',
      color: '#FB923C',
    },
    {
      id: 'geminiCli',
      agentId: 'geminiCli',
      name: 'Gemini CLI',
      short: 'GEMINI CLI',
      color: '#2DD4BF',
    },
    {
      id: 'grok',
      agentId: 'grok',
      name: 'Grok CLI',
      short: 'GROK CLI',
      color: '#F43F5E',
    },
  ];

  const platformAcc = Object.fromEntries(
    platformDefs.map((d) => [
      d.id,
      {
        ...d,
        enabled: Boolean(config.enabledAgents[d.agentId]),
        installed: Boolean(
          agents.find((a) => a.id === d.agentId)?.installed
        ),
        calls: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        costUsd: 0,
        inputCostUsd: 0,
        cacheCostUsd: 0,
        outputCostUsd: 0,
        cacheSavedUsd: 0,
      },
    ])
  );

  for (const [agentId, res] of Object.entries(rawByAgent)) {
    if (!config.enabledAgents[agentId]) continue;
    for (const ev of res.events) {
      if (rangeCutoffMs !== null && ev.ts < rangeCutoffMs) continue;
      let pKey = agentId;
      if (agentId === 'antigravity') {
        const pool = classifyAntigravityPool(ev.model);
        pKey = pool === 'antigravityClaude' ? 'ag-claude' : 'ag-gemini';
      }
      const p = platformAcc[pKey];
      if (!p) continue;
      const cw = ev.cacheWriteTokens || 0;
      const c = calculateTokenCost(
        ev.model,
        ev.inputTokens,
        ev.cacheReadTokens,
        ev.outputTokens,
        agentId,
        cw
      );
      p.calls += 1;
      p.inputTokens += ev.inputTokens + cw;
      p.cacheReadTokens += ev.cacheReadTokens;
      p.outputTokens += ev.outputTokens;
      p.totalTokens += ev.inputTokens + cw + ev.cacheReadTokens + ev.outputTokens;
      p.costUsd += c.totalCostUsd;
      p.inputCostUsd += c.inputCostUsd;
      p.cacheCostUsd += c.cacheCostUsd;
      p.outputCostUsd += c.outputCostUsd;
      p.cacheSavedUsd += c.cacheSavedUsd;
    }
  }

  const allPlatformsUsd = Object.values(platformAcc).reduce((s, p) => s + p.costUsd, 0);
  const allPlatformsTokens = Object.values(platformAcc).reduce((s, p) => s + p.totalTokens, 0);
  const platformCosts = Object.values(platformAcc).map((p) => ({
    ...p,
    costUsd: roundUsd(p.costUsd, 4),
    inputCostUsd: roundUsd(p.inputCostUsd, 4),
    cacheCostUsd: roundUsd(p.cacheCostUsd, 4),
    outputCostUsd: roundUsd(p.outputCostUsd, 4),
    cacheSavedUsd: roundUsd(p.cacheSavedUsd, 4),
    sharePct:
      allPlatformsUsd > 0 ? Math.round((p.costUsd / allPlatformsUsd) * 1000) / 10 : 0,
    tokenSharePct:
      allPlatformsTokens > 0
        ? Math.round((p.totalTokens / allPlatformsTokens) * 1000) / 10
        : 0,
  }));

  const validFilter =
    agentFilter === 'all' ||
    agentFilter === 'ag-gemini' ||
    agentFilter === 'ag-claude' ||
    Object.prototype.hasOwnProperty.call(AGENT_META, agentFilter)
      ? agentFilter
      : 'all';

  let totalCalls = 0;
  let totalConversations = 0;
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let totalTokens = 0;
  let totalCostUsd = 0;
  let inputCostUsd = 0;
  let cacheCostUsd = 0;
  let outputCostUsd = 0;
  let cacheSavedUsd = 0;
  let withoutCacheCostUsd = 0;

  const modelMap = new Map();
  const bucketMap = new Map();
  const convTotals = [];

  for (const [agentId, res] of Object.entries(rawByAgent)) {
    if (!config.enabledAgents[agentId]) continue;
    const isAgSubFilter = validFilter === 'ag-gemini' || validFilter === 'ag-claude';
    if (isAgSubFilter) {
      if (agentId !== 'antigravity') continue;
    } else if (validFilter !== 'all' && validFilter !== agentId) {
      continue;
    }

    for (const conv of res.conversations) {
      let convCalls = 0;
      let convInp = 0;
      let convCac = 0;
      let convOut = 0;
      let convCostUsd = 0;
      let convSavedUsd = 0;
      let convLastTs = 0;
      const convModels = new Set();

      for (const ev of conv.events) {
        if (rangeCutoffMs !== null && ev.ts < rangeCutoffMs) continue;
        if (
          validFilter === 'ag-gemini' &&
          classifyAntigravityPool(ev.model) !== 'antigravityGemini'
        ) {
          continue;
        }
        if (
          validFilter === 'ag-claude' &&
          classifyAntigravityPool(ev.model) !== 'antigravityClaude'
        ) {
          continue;
        }
        const cw = ev.cacheWriteTokens || 0;
        const evFreshIn = ev.inputTokens + cw;
        const evTot = evFreshIn + ev.cacheReadTokens + ev.outputTokens;
        const evCost = calculateTokenCost(
          ev.model,
          ev.inputTokens,
          ev.cacheReadTokens,
          ev.outputTokens,
          agentId,
          cw
        );

        totalCalls += 1;
        inputTokens += evFreshIn;
        cacheReadTokens += ev.cacheReadTokens;
        outputTokens += ev.outputTokens;
        totalTokens += evTot;
        totalCostUsd += evCost.totalCostUsd;
        inputCostUsd += evCost.inputCostUsd;
        cacheCostUsd += evCost.cacheCostUsd;
        outputCostUsd += evCost.outputCostUsd;
        cacheSavedUsd += evCost.cacheSavedUsd;
        withoutCacheCostUsd += evCost.withoutCacheCostUsd;

        convCalls += 1;
        convInp += evFreshIn;
        convCac += ev.cacheReadTokens;
        convOut += ev.outputTokens;
        convCostUsd += evCost.totalCostUsd;
        convSavedUsd += evCost.cacheSavedUsd;
        if (ev.ts > convLastTs) convLastTs = ev.ts;
        convModels.add(formatModelName(ev.model));

        const mKey = `${agentId}::${ev.model}`;
        if (!modelMap.has(mKey)) {
          modelMap.set(mKey, {
            id: ev.model,
            agent: agentId,
            agentName: AGENT_META[agentId].name,
            agentColor: AGENT_META[agentId].color,
            name: formatModelName(ev.model),
            calls: 0,
            inputTokens: 0,
            cacheReadTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            costUsd: 0,
            inputCostUsd: 0,
            cacheCostUsd: 0,
            outputCostUsd: 0,
            cacheSavedUsd: 0,
            rate: evCost.rate,
          });
        }
        const m = modelMap.get(mKey);
        m.calls += 1;
        m.inputTokens += evFreshIn;
        m.cacheReadTokens += ev.cacheReadTokens;
        m.outputTokens += ev.outputTokens;
        m.totalTokens += evTot;
        m.costUsd += evCost.totalCostUsd;
        m.inputCostUsd += evCost.inputCostUsd;
        m.cacheCostUsd += evCost.cacheCostUsd;
        m.outputCostUsd += evCost.outputCostUsd;
        m.cacheSavedUsd += evCost.cacheSavedUsd;

        const bKey = getBucketKey(new Date(ev.ts), useHourly);
        if (!bucketMap.has(bKey)) {
          bucketMap.set(bKey, {
            label: bKey,
            sortTs: ev.ts,
            totalTokens: 0,
            costUsd: 0,
            calls: 0,
          });
        }
        const b = bucketMap.get(bKey);
        b.totalTokens += evTot;
        b.costUsd += evCost.totalCostUsd;
        b.calls += 1;
      }

      if (convCalls > 0) {
        totalConversations += 1;
        convTotals.push({
          id: conv.id,
          agent: agentId,
          agentName: AGENT_META[agentId].short,
          agentColor: AGENT_META[agentId].color,
          title: conv.title,
          calls: convCalls,
          totalTokens: convInp + convCac + convOut,
          costUsd: roundUsd(convCostUsd, 4),
          cacheSavedUsd: roundUsd(convSavedUsd, 4),
          models: Array.from(convModels),
          taskState: conv.taskState,
          lastActiveAt: new Date(convLastTs).toISOString(),
        });
      }
    }
  }

  const currInfo = getCurrencyInfo(config.currency);
  const costSummary = {
    currency: currInfo.code,
    symbol: currInfo.symbol,
    currencyName: currInfo.name,
    rateFromUsd: currInfo.rateFromUsd,
    decimals: currInfo.decimals,
    totalUsd: roundUsd(totalCostUsd, 4),
    inputUsd: roundUsd(inputCostUsd, 4),
    cacheUsd: roundUsd(cacheCostUsd, 4),
    outputUsd: roundUsd(outputCostUsd, 4),
    cacheSavedUsd: roundUsd(cacheSavedUsd, 4),
    withoutCacheUsd: roundUsd(withoutCacheCostUsd, 4),
    savingsPct:
      withoutCacheCostUsd > 0
        ? Math.round((cacheSavedUsd / withoutCacheCostUsd) * 1000) / 10
        : 0,
    totalConverted: roundUsd(convertUsd(totalCostUsd, currInfo.code), 2),
    cacheSavedConverted: roundUsd(convertUsd(cacheSavedUsd, currInfo.code), 2),
    formattedTotal: formatCurrencyValue(totalCostUsd, currInfo.code),
    formattedUsd: formatCurrencyValue(totalCostUsd, 'USD'),
    formattedCacheSaved: formatCurrencyValue(cacheSavedUsd, currInfo.code),
    currencies: CURRENCIES,
  };

  const modelsOut = Array.from(modelMap.values())
    .map((m) => {
      const promptTok = m.inputTokens + m.cacheReadTokens;
      return {
        ...m,
        costUsd: roundUsd(m.costUsd, 4),
        inputCostUsd: roundUsd(m.inputCostUsd, 4),
        cacheCostUsd: roundUsd(m.cacheCostUsd, 4),
        outputCostUsd: roundUsd(m.outputCostUsd, 4),
        cacheSavedUsd: roundUsd(m.cacheSavedUsd, 4),
        cacheHitPct:
          promptTok > 0 ? Math.round((m.cacheReadTokens / promptTok) * 1000) / 10 : 0,
        tokenSharePct:
          totalTokens > 0 ? Math.round((m.totalTokens / totalTokens) * 1000) / 10 : 0,
        costSharePct:
          totalCostUsd > 0 ? Math.round((m.costUsd / totalCostUsd) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.totalTokens - a.totalTokens || b.calls - a.calls);

  const timelineOut = Array.from(bucketMap.values())
    .map((b) => ({ ...b, costUsd: roundUsd(b.costUsd, 4) }))
    .sort((a, b) => a.sortTs - b.sortTs)
    .slice(-24);

  const totalPrompt = inputTokens + cacheReadTokens;
  const cacheHitRate =
    totalPrompt > 0 ? Math.round((cacheReadTokens / totalPrompt) * 1000) / 10 : 0;

  const readUpToTs = Number(config.taskRead?.readUpToTs) || 0;
  const readByTaskId = config.taskRead?.byTaskId || {};
  const initialUnreadCutoff = readUpToTs > 0 ? readUpToTs : now - 60 * 60 * 1000;
  const recentWindowMs = 24 * 60 * 60 * 1000;
  const allTasks = [];

  for (const [agentId, res] of Object.entries(rawByAgent)) {
    if (!config.enabledAgents[agentId]) continue;
    for (const conv of res.conversations) {
      const updatedAt = conv.lastUpdatedAt || 0;
      const completedAt = conv.lastCompletedAt || 0;
      const isRunning = conv.taskState === 'running';
      if (!isRunning && now - Math.max(updatedAt, completedAt) > recentWindowMs) {
        continue;
      }
      const perTaskRead = Number(readByTaskId[conv.id]) || 0;
      const effectiveRead = Math.max(initialUnreadCutoff, perTaskRead);
      const isUnread = !isRunning && completedAt > effectiveRead;

      allTasks.push({
        id: conv.id,
        agent: agentId,
        agentName: AGENT_META[agentId].name,
        agentShort: AGENT_META[agentId].short,
        agentColor: AGENT_META[agentId].color,
        title: conv.title,
        status: isRunning ? 'running' : isUnread ? 'unread' : 'done',
        isRunning,
        isUnread,
        updatedAt: updatedAt ? new Date(updatedAt).toISOString() : null,
        completedAt: completedAt ? new Date(completedAt).toISOString() : null,
        sortTs: Math.max(updatedAt, completedAt),
      });
    }
  }

  const statusRank = { running: 0, unread: 1, done: 2 };
  allTasks.sort((a, b) => {
    const r = statusRank[a.status] - statusRank[b.status];
    if (r !== 0) return r;
    return b.sortTs - a.sortTs;
  });

  const runningCount = allTasks.filter((t) => t.isRunning).length;
  const unreadCount = allTasks.filter((t) => t.isUnread).length;
  const tasks = {
    showInHud: config.hud?.showTasksInHud !== false,
    collapsed: Boolean(config.hud?.tasksCollapsed),
    runningCount,
    unreadCount,
    items: allTasks.slice(0, 8),
  };

  if (tasks.showInHud && runningCount > 0) {
    menuParts.push(`▶${runningCount}`);
  }

  return {
    version: '1.0.0',
    demoMode: useDemo,
    range: validRange,
    agentFilter: validFilter,
    generatedAt: new Date(now).toISOString(),
    catalogRates: getCatalogRates(),
    diagnostics: {
      settingsPath: getSettingsFilePath(),
      brainDirs: agRes.brainDirs || [],
      brainFolderCount: agRes.brainFolderCount || 0,
      transcriptCount: agRes.transcriptCount || 0,
      antigravityEvents: agRes.events.length,
      pluginDirExists: Boolean(agRes.pluginDirExists),
      mcpRegistered: Boolean(agRes.mcpRegistered),
      nodeExecPath: process.execPath,
      nodeVersion: process.version,
      platform: `${process.platform} (${process.arch})`,
      agyCli: {
        installed: Boolean(agyOfficial?.installed),
        path: agyOfficial?.path || null,
        state: agyOfficial?.state || 'not_installed',
        updatedAt: agyOfficial?.updatedAt || null,
        error: agyOfficial?.error || null,
      },
      grokCli: {
        installed: Boolean(grokOfficial?.installed),
        path: grokOfficial?.path || null,
        state: grokOfficial?.state || 'not_installed',
        updatedAt: grokOfficial?.updatedAt || null,
        error: grokOfficial?.error || null,
      },
    },
    config,
    agents,
    pills,
    tasks,
    menuBarText: menuParts.length > 0 ? menuParts.join(' · ') : 'Model Usage',
    totalCalls,
    totalConversations,
    inputTokens,
    cacheReadTokens,
    outputTokens,
    totalTokens,
    cacheHitRate,
    costSummary,
    platformCosts,
    models: modelsOut,
    timeline: timelineOut,
    topConversations: convTotals
      .sort((a, b) => b.totalTokens - a.totalTokens || b.calls - a.calls)
      .slice(0, MAX_CONVERSATIONS_IN_RANKING),
    quotas: {
      countMode: config.countMode,
      weights: TOKEN_WEIGHTS,
      antigravityGemini: agGeminiQuota,
      antigravityClaude: agClaudeQuota,
      codex: codexQuota,
      claudeCode: claudeCodeQuota,
      grok: grokQuota,
    },
  };
}
async function calibrateFromOfficialPct(input = {}) {
  const cfg = loadConfig();
  const range = input.range || DEFAULT_RANGE;
  const agentFilter = input.agentFilter || 'all';
  const currentStats = await collectUsageStats(range, agentFilter, cfg);
  const nowIso = new Date().toISOString();

  function applyCal(poolKey, windowKey, limitField, anchorField, rawPct) {
    if (rawPct === undefined || rawPct === null || rawPct === '') return;
    const pct = Number(rawPct);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return;

    const win = currentStats.quotas[poolKey][windowKey];
    const poolCfg = cfg.pools[poolKey];
    const usedFraction = (100 - pct) / 100;

    if (win.usedUnits > 0 && usedFraction >= 0.01) {
      const inferredM = win.usedUnits / usedFraction / 1_000_000;
      poolCfg[limitField] = Math.max(0.05, Math.round(inferredM * 100) / 100);
    }

    poolCfg[anchorField] = {
      calibratedAt: nowIso,
      officialRemainingPct: Math.round(pct * 10) / 10,
      usedAtCalibration: win.usedUnits,
      refreshAt: win.refreshAt,
      countMode: cfg.countMode,
    };
  }

  applyCal('antigravityGemini', 'window5h', 'limit5hM', 'anchor5h', input.gemini5hPct);
  applyCal('antigravityGemini', 'window7d', 'limit7dM', 'anchor7d', input.gemini7dPct);
  applyCal('antigravityClaude', 'window5h', 'limit5hM', 'anchor5h', input.claude5hPct);
  applyCal('antigravityClaude', 'window7d', 'limit7dM', 'anchor7d', input.claude7dPct);
  applyCal('claudeCode', 'window5h', 'limit5hM', 'anchor5h', input.claudeCode5hPct);
  applyCal('claudeCode', 'window7d', 'limit7dM', 'anchor7d', input.claudeCode7dPct);

  const saved = saveConfig(cfg);
  return collectUsageStats(range, agentFilter, saved);
}
async function updateSettings(input = {}) {
  const prev = loadConfig();
  const modeChanged = input.countMode && input.countMode !== prev.countMode;
  const clearAnchors = Boolean(input.clearAnchors || modeChanged);

  const next = {
    version: 1,
    countMode: input.countMode || prev.countMode,
    currency: input.currency || prev.currency,
    theme: input.theme || prev.theme,
    demoMode:
      input.demoMode !== undefined ? Boolean(input.demoMode) : Boolean(prev.demoMode),
    enabledAgents: {
      ...prev.enabledAgents,
      ...(input.enabledAgents || {}),
    },
    hud: {
      ...prev.hud,
      ...(input.hud || {}),
    },
    taskRead: prev.taskRead,
    pools: {
      antigravityGemini: {
        limit5hM: input.gemini5hM ?? prev.pools.antigravityGemini.limit5hM,
        limit7dM: input.gemini7dM ?? prev.pools.antigravityGemini.limit7dM,
        anchor5h: clearAnchors ? null : prev.pools.antigravityGemini.anchor5h,
        anchor7d: clearAnchors ? null : prev.pools.antigravityGemini.anchor7d,
      },
      antigravityClaude: {
        limit5hM: input.claude5hM ?? prev.pools.antigravityClaude.limit5hM,
        limit7dM: input.claude7dM ?? prev.pools.antigravityClaude.limit7dM,
        anchor5h: clearAnchors ? null : prev.pools.antigravityClaude.anchor5h,
        anchor7d: clearAnchors ? null : prev.pools.antigravityClaude.anchor7d,
      },
      claudeCode: {
        limit5hM: input.claudeCode5hM ?? prev.pools.claudeCode.limit5hM,
        limit7dM: input.claudeCode7dM ?? prev.pools.claudeCode.limit7dM,
        anchor5h: clearAnchors ? null : prev.pools.claudeCode.anchor5h,
        anchor7d: clearAnchors ? null : prev.pools.claudeCode.anchor7d,
      },
    },
  };

  const saved = saveConfig(next);
  return collectUsageStats(
    input.range || DEFAULT_RANGE,
    input.agentFilter || 'all',
    saved
  );
}
async function markTasksRead(input = {}) {
  const cfg = loadConfig();
  const now = Date.now();
  const prevRead = cfg.taskRead || { readUpToTs: 0, byTaskId: {} };

  if (input.all) {
    cfg.taskRead = {
      readUpToTs: now,
      byTaskId: {},
    };
  } else if (typeof input.taskId === 'string' && input.taskId.trim()) {
    const weekAgo = now - SEVEN_DAYS_MS;
    const pruned = {};
    for (const [k, v] of Object.entries(prevRead.byTaskId || {})) {
      if (Number(v) >= weekAgo) pruned[k] = Number(v);
    }
    pruned[input.taskId.trim()] = now;
    cfg.taskRead = {
      readUpToTs: prevRead.readUpToTs || 0,
      byTaskId: pruned,
    };
  }

  const saved = saveConfig(cfg);
  return collectUsageStats(
    input.range || DEFAULT_RANGE,
    input.agentFilter || 'all',
    saved
  );
}
async function resetAllSettings(range = DEFAULT_RANGE, agentFilter = 'all') {
  const saved = saveConfig(structuredClone(DEFAULT_CONFIG));
  return collectUsageStats(range, agentFilter, saved);
}

exports.collectUsageStats = collectUsageStats;
exports.calibrateFromOfficialPct = calibrateFromOfficialPct;
exports.updateSettings = updateSettings;
exports.markTasksRead = markTasksRead;
exports.resetAllSettings = resetAllSettings;
exports.formatModelName = formatModelName;
exports.DEFAULT_RANGE = DEFAULT_RANGE;
exports.AGENT_META = AGENT_META;

  },
  "./mcp-stdio.mjs": function(module, exports, __require) {
const readline = require("node:readline");
/**
 * Zero-Dependency MCP JSON-RPC 2.0 Stdio Server
 * Implements Model Context Protocol 2024-11-05 / 2025-03-26 over newline-delimited
 * JSON-RPC 2.0 on stdin/stdout without external dependencies.
 */
class McpStdioServer {
  constructor(serverInfo, capabilities = { tools: {}, resources: {} }) {
    this.serverInfo = serverInfo;
    this.capabilities = capabilities;
    this.handlers = new Map();
  }

  setMethodHandler(method, fn) {
    this.handlers.set(method, fn);
  }

  send(obj) {
    process.stdout.write(`${JSON.stringify(obj)}\n`);
  }

  async handleMessage(msg) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') return;

    const isRequest = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
    const method = msg.method;

    if (!method) return;

    if (method === 'initialize') {
      const clientProto = msg.params?.protocolVersion || '2024-11-05';
      if (isRequest) {
        this.send({
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            protocolVersion: clientProto,
            capabilities: this.capabilities,
            serverInfo: this.serverInfo,
          },
        });
      }
      return;
    }

    if (method === 'ping') {
      if (isRequest) {
        this.send({ jsonrpc: '2.0', id: msg.id, result: {} });
      }
      return;
    }

    if (method.startsWith('notifications/')) {
      const h = this.handlers.get(method);
      if (h) {
        try {
          await h(msg.params || {});
        } catch {
          // Ignore notification handler errors
        }
      }
      return;
    }

    const handler = this.handlers.get(method);
    if (!handler) {
      if (isRequest) {
        this.send({
          jsonrpc: '2.0',
          id: msg.id,
          error: {
            code: -32601,
            message: `Method not found: ${method}`,
          },
        });
      }
      return;
    }

    try {
      const result = await handler(msg.params || {});
      if (isRequest) {
        this.send({
          jsonrpc: '2.0',
          id: msg.id,
          result: result ?? {},
        });
      }
    } catch (err) {
      if (isRequest) {
        this.send({
          jsonrpc: '2.0',
          id: msg.id,
          error: {
            code: -32603,
            message: err?.message || 'Internal MCP server error',
          },
        });
      }
    }
  }

  start() {
    return new Promise((resolve) => {
      const rl = readline.createInterface({
        input: process.stdin,
        crlfDelay: Infinity,
      });

      const pending = new Set();
      let stdinClosed = false;

      const maybeFinish = () => {
        if (stdinClosed && pending.size === 0) {
          resolve();
        }
      };

      rl.on('line', (line) => {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('{')) return;
        let parsed;
        try {
          parsed = JSON.parse(trimmed);
        } catch {
          return;
        }
        const p = this.handleMessage(parsed).finally(() => {
          pending.delete(p);
          maybeFinish();
        });
        pending.add(p);
      });

      rl.on('close', () => {
        stdinClosed = true;
        maybeFinish();
      });
    });
  }
}

exports.McpStdioServer = McpStdioServer;

  },
  "./server.mjs": function(module, exports, __require) {
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");
const { McpStdioServer } = __require("./mcp-stdio.mjs");
const { collectUsageStats, calibrateFromOfficialPct, updateSettings, markTasksRead, resetAllSettings, DEFAULT_RANGE } = __require("./usage.mjs");
const { VALID_CURRENCY_CODES } = __require("./pricing.mjs");
const { VALID_THEMES } = __require("./config.mjs");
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
async function startHttpServer({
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
        name: 'Model Usage Dashboard',
        description:
          'Unified AI agent quota and token usage monitor for Antigravity, OpenAI Codex, Claude Code, Gemini CLI & Grok CLI.',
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
        title: 'Model Usage',
        description:
          'Open the Model Usage dashboard to inspect live quotas, token volume, prompt-cache hit rates, and top conversations across Antigravity, Codex, Claude Code, Gemini CLI, and Grok CLI.',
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
              { type: 'aux_pane', title: 'Model Usage' },
              { type: 'global', title: 'Model Usage' },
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
function runServerMain() {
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

exports.startHttpServer = startHttpServer;
exports.runServerMain = runServerMain;

  },
  "./cli.mjs": function(module, exports, __require) {
/**
 * ORBIT // Terminal CLI (`orbit-usage`)
 * Quick terminal telemetry readout + local web server launcher.
 */
const { collectUsageStats, DEFAULT_RANGE } = __require("./usage.mjs");
const { formatCurrencyValue } = __require("./pricing.mjs");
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
    const { startHttpServer } = await Promise.resolve(__require("./server.mjs"));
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
    `  ${C.bold}${C.cyan}MODEL USAGE${C.reset}  ${C.dim}[Window: ${stats.range.toUpperCase()} · Currency: ${curr}${stats.demoMode ? ' · DEMO' : ''}]${C.reset}`
  );
  console.log(`  ${C.dim}${'─'.repeat(68)}${C.reset}`);

  // 1. Quota pools first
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

  // 2. Token & activity summary before cost
  console.log(
    `  ${C.bold}Total Tokens:${C.reset} ${C.cyan}${fmtTok(stats.totalTokens)}${C.reset} ` +
      `${C.dim}(In: ${fmtTok(stats.inputTokens)} · Cache: ${fmtTok(stats.cacheReadTokens)} · Out: ${fmtTok(stats.outputTokens)})${C.reset}`
  );
  console.log(
    `  ${C.bold}Activity:${C.reset} ${stats.totalCalls} calls across ${stats.totalConversations} sessions · ${stats.cacheHitRate}% prompt cache hit`
  );
  console.log(
    `  ${C.bold}Est. API Cost:${C.reset} ${C.dim}${stats.costSummary.formattedTotal} (cache saved ${stats.costSummary.formattedCacheSaved}, ${stats.costSummary.savingsPct}%)${C.reset}`
  );
  console.log('');

  // 3. Models table (tokens first, cost secondary)
  if (stats.models.length > 0) {
    console.log(`  ${C.bold}MODEL USAGE BREAKDOWN${C.reset}`);
    for (const m of stats.models.slice(0, 8)) {
      const costStr = formatCurrencyValue(m.costUsd, curr);
      console.log(
        `  ${m.name.padEnd(24)} ${C.dim}${m.agentName.padEnd(14)}${C.reset} ` +
          `${fmtTok(m.totalTokens).padStart(9)} tok  ${String(m.calls).padStart(3)} calls  ` +
          `${C.dim}(${m.cacheHitPct}% cache · ${costStr})${C.reset}`
      );
    }
    console.log('');
  }
}

runCli().catch((err) => {
  console.error('[orbit-usage] CLI error:', err);
  process.exit(1);
});



  }
};
const __cache = {};
function __require(id) {
  if (__cache[id]) return __cache[id].exports;
  const factory = __modules[id];
  if (!factory) throw new Error('Module not bundled: ' + id);
  const mod = { exports: {} };
  __cache[id] = mod;
  factory(mod, mod.exports, __require);
  return mod.exports;
}
__require("./cli.mjs");
