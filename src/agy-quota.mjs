import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';

const AGY_OFFICIAL_TTL_MS = 60_000;
const AGY_AUTH_RETRY_MS = 30_000;
const AGY_MAX_STALE_MS = 15 * 60_000;
const AGY_CMD_TIMEOUT_MS = 30_000;
const AGY_FIRST_WAIT_MS = 4_500;

const HOME = os.homedir();
const CACHE_PATH = path.join(HOME, '.gemini', 'config', 'orbit-usage-agy-cache.json');

let memoryCache = null;
let inFlightPromise = null;

export function findAgyBinary() {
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

export async function getOfficialAntigravityQuota({ force = false } = {}) {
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
