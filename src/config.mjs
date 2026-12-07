import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import { DEFAULT_CURRENCY, VALID_CURRENCY_CODES } from './pricing.mjs';

export const TOKEN_WEIGHTS = {
  input: 1.0,
  cacheRead: 0.1,
  output: 5.0,
};

export const VALID_THEMES = ['obsidian', 'carbon', 'daylight'];

export const DEFAULT_CONFIG = {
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

export function getSettingsFilePath() {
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

export function sanitizeConfig(raw = {}) {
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

export function loadConfig() {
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

export function saveConfig(nextConfig) {
  const cleaned = sanitizeConfig({ ...nextConfig, version: 1 });
  const filePath = getSettingsFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(cleaned, null, 2), 'utf8');
  return cleaned;
}
