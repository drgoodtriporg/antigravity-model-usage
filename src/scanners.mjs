import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';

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

export function flushScanCache() {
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

export async function scanAntigravity(scanCutoffMs) {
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

export async function scanCodex(scanCutoffMs) {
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

export async function scanClaudeCode(scanCutoffMs) {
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

export async function scanGeminiCli(scanCutoffMs) {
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

export async function scanGrok(scanCutoffMs) {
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
