/**
 * ORBIT // Model Pricing & Multi-Currency Cost Engine
 * ------------------------------------------------------------------
 * Translates raw token telemetry (Fresh Input, Cache Write, Cache Read,
 * Output & Reasoning) into equivalent public API dollar costs, prompt-cache
 * savings, and localized currency values.
 */

export const DEFAULT_CURRENCY = 'USD';

export const CURRENCIES = {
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

export const VALID_CURRENCY_CODES = Object.keys(CURRENCIES);

/**
 * Reference public API pricing rules (USD per 1M tokens).
 * Ordered from most specific to general family fallbacks.
 */
export const MODEL_PRICING_RULES = [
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

export function getCatalogRates() {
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

export function resolveModelPricing(rawModel, agentId = '') {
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

export function calculateTokenCost(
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

export function roundUsd(v, digits = 4) {
  const factor = 10 ** digits;
  return Math.round((Number(v) || 0) * factor) / factor;
}

export function getCurrencyInfo(code) {
  const upper = String(code || DEFAULT_CURRENCY).toUpperCase();
  return CURRENCIES[upper] || CURRENCIES[DEFAULT_CURRENCY];
}

export function convertUsd(usd, currencyCode = DEFAULT_CURRENCY) {
  const info = getCurrencyInfo(currencyCode);
  return (Number(usd) || 0) * info.rateFromUsd;
}

export function formatCurrencyValue(usd, currencyCode = DEFAULT_CURRENCY) {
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
