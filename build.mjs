import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
const VERSION = pkg.version || '1.0.0';

/**
 * Transform an internal ES module source string into a CommonJS factory body
 * with full lexical scope isolation per module (zero external bundler needed).
 */
function transformEsmToCjsBody(srcCode) {
  let code = srcCode.replace(/^#!.*\n/, '');

  // 1. Default node/local imports: import fs from 'node:fs';
  code = code.replace(
    /^\s*import\s+([A-Za-z0-9_$]+)\s+from\s+['"]([^'"]+)['"];?\s*$/gm,
    (_, ident, spec) => {
      const fn = spec.startsWith('.') ? '__require' : 'require';
      return `const ${ident} = ${fn}(${JSON.stringify(spec)});`;
    }
  );

  // 2. Named imports (single or multi-line): import { a, b as c } from '...';
  code = code.replace(
    /^\s*import\s*\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"];?\s*$/gm,
    (_, names, spec) => {
      const destructured = names
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.replace(/\s+as\s+/, ': '))
        .join(', ');
      const fn = spec.startsWith('.') ? '__require' : 'require';
      return `const { ${destructured} } = ${fn}(${JSON.stringify(spec)});`;
    }
  );

  // 3. Dynamic local import('./foo.mjs')
  code = code.replace(
    /\bimport\(\s*['"](\.[^'"]+)['"]\s*\)/g,
    (_, spec) => `Promise.resolve(__require(${JSON.stringify(spec)}))`
  );

  // 4. Exports
  const exportedNames = [];

  code = code.replace(/^\s*export\s+async\s+function\s+([A-Za-z0-9_$]+)/gm, (_, name) => {
    exportedNames.push(name);
    return `async function ${name}`;
  });

  code = code.replace(/^\s*export\s+function\s+([A-Za-z0-9_$]+)/gm, (_, name) => {
    exportedNames.push(name);
    return `function ${name}`;
  });

  code = code.replace(/^\s*export\s+class\s+([A-Za-z0-9_$]+)/gm, (_, name) => {
    exportedNames.push(name);
    return `class ${name}`;
  });

  code = code.replace(/^\s*export\s+(const|let|var)\s+([A-Za-z0-9_$]+)/gm, (_, kw, name) => {
    exportedNames.push(name);
    return `${kw} ${name}`;
  });

  const exportLines = exportedNames.map((n) => `exports.${n} = ${n};`).join('\n');
  return `${code}\n${exportLines}\n`;
}

function bundleNodeCjs(entryRel, moduleFiles, shebang = '') {
  const factories = [];
  for (const rel of moduleFiles) {
    const abs = path.join(__dirname, 'src', rel);
    const raw = fs.readFileSync(abs, 'utf8');
    const body = transformEsmToCjsBody(raw);
    const key = `./${rel}`;
    factories.push(
      `  ${JSON.stringify(key)}: function(module, exports, __require) {\n${body}\n  }`
    );
  }

  return `${shebang}// Auto-generated zero-dependency bundle — ORBIT v${VERSION}
'use strict';
const __modules = {
${factories.join(',\n')}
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
__require(${JSON.stringify(`./${entryRel}`)});
`;
}

const pluginDistDir = path.join(__dirname, 'plugin', 'dist');
fs.mkdirSync(pluginDistDir, { recursive: true });

const backendModules = [
  'pricing.mjs',
  'config.mjs',
  'agy-quota.mjs',
  'grok-quota.mjs',
  'demo-data.mjs',
  'scanners.mjs',
  'usage.mjs',
  'mcp-stdio.mjs',
  'server.mjs',
];

// 1. Bundle zero-dependency server.cjs (MCP stdio + Local Web + HUD HTTP bridge)
const serverBundle = bundleNodeCjs('server.mjs', backendModules);
const serverOutPath = path.join(pluginDistDir, 'server.cjs');
fs.writeFileSync(serverOutPath, serverBundle, 'utf8');
console.log(`Built plugin/dist/server.cjs (${Buffer.byteLength(serverBundle, 'utf8')} bytes)`);

// 2. Bundle zero-dependency cli.cjs (`orbit-usage` terminal CLI)
const cliBundle = bundleNodeCjs(
  'cli.mjs',
  [...backendModules, 'cli.mjs'],
  '#!/usr/bin/env node\n'
);
const cliOutPath = path.join(pluginDistDir, 'cli.cjs');
fs.writeFileSync(cliOutPath, cliBundle, { encoding: 'utf8', mode: 0o755 });
fs.chmodSync(cliOutPath, 0o755);
console.log(`Built plugin/dist/cli.cjs (${Buffer.byteLength(cliBundle, 'utf8')} bytes)`);

// 3. Bundle self-contained interactive dashboard HTML (`plugin/dist/app.html`)
const mcpClientJs = fs
  .readFileSync(path.join(__dirname, 'src', 'mcp-app-client.mjs'), 'utf8')
  .replace(/^\s*export\s+class\s+/gm, 'class ');
const appJs = fs
  .readFileSync(path.join(__dirname, 'src', 'app.js'), 'utf8')
  .replace(/^\s*import\s+.*from\s+['"]\.\/mcp-app-client\.mjs['"];?\s*$/gm, '');
const stylesCss = fs.readFileSync(path.join(__dirname, 'src', 'styles.css'), 'utf8');

const appHtml = `<!doctype html>
<html lang="en" data-theme="obsidian">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ORBIT — AI Agent Model Usage & API Cost Telemetry</title>
  <meta name="description" content="Unified quota monitor, token analytics, prompt-cache savings, and multi-currency API cost dashboard for Antigravity 2.0, OpenAI Codex, Claude Code, Gemini CLI, and Grok CLI." />
  <style>
${stylesCss}
  </style>
</head>
<body>
  <div id="app"></div>
  <script type="module">
${mcpClientJs}
${appJs}
  </script>
</body>
</html>
`;

const appHtmlPath = path.join(pluginDistDir, 'app.html');
fs.writeFileSync(appHtmlPath, appHtml, 'utf8');
console.log(`Built plugin/dist/app.html (${Buffer.byteLength(appHtml, 'utf8')} bytes)`);

// 4. Copy floating desktop HUD capsule HTML & 8-point verification script
const hudSrc = path.join(__dirname, 'src', 'hud.html');
const hudDest = path.join(pluginDistDir, 'hud.html');
fs.copyFileSync(hudSrc, hudDest);
console.log(`Copied plugin/dist/hud.html (${fs.statSync(hudDest).size} bytes)`);

const pluginBinDir = path.join(__dirname, 'plugin', 'bin');
fs.mkdirSync(pluginBinDir, { recursive: true });
const verifySrc = path.join(__dirname, 'verify.mjs');
if (fs.existsSync(verifySrc)) {
  const verifyDest = path.join(pluginBinDir, 'verify.mjs');
  fs.copyFileSync(verifySrc, verifyDest);
  fs.chmodSync(verifyDest, 0o755);
  console.log(`Copied plugin/bin/verify.mjs (${fs.statSync(verifyDest).size} bytes)`);
}

// 5. Optional `--zip` cross-platform release archive builder
if (process.argv.includes('--zip')) {
  const releaseDir = path.join(__dirname, 'release');
  const stageRoot = path.join(releaseDir, '_stage');
  const stageDir = path.join(stageRoot, 'antigravity-model-usage');
  const zipName = `orbit-antigravity-model-usage-v${VERSION}.zip`;
  const zipPath = path.join(releaseDir, zipName);

  fs.rmSync(stageRoot, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });
  if (fs.existsSync(zipPath)) fs.rmSync(zipPath);

  const rootFiles = [
    'README.md',
    'INSTALL_FOR_AI.md',
    'verify.mjs',
    'install.sh',
    'uninstall.sh',
    'Install-Mac.command',
    'Uninstall-Mac.command',
    'Install-Windows.bat',
    'Uninstall-Windows.bat',
  ];

  for (const rel of rootFiles) {
    const src = path.join(__dirname, rel);
    if (fs.existsSync(src)) {
      const dest = path.join(stageDir, rel);
      if (rel.endsWith('.bat')) {
        const crlf = fs.readFileSync(src, 'utf8').replace(/\r?\n/g, '\r\n');
        fs.writeFileSync(dest, crlf, 'utf8');
      } else {
        fs.copyFileSync(src, dest);
        if (rel.endsWith('.sh') || rel.endsWith('.command') || rel.endsWith('.mjs')) {
          fs.chmodSync(dest, 0o755);
        }
      }
    }
  }

  fs.cpSync(path.join(__dirname, 'plugin'), path.join(stageDir, 'plugin'), {
    recursive: true,
    filter: (p) => !path.basename(p).startsWith('.DS_Store'),
  });

  if (fs.existsSync(path.join(__dirname, 'macos-src'))) {
    fs.cpSync(path.join(__dirname, 'macos-src'), path.join(stageDir, 'macos-src'), {
      recursive: true,
    });
  }

  try {
    execFileSync('zip', ['-qry', zipPath, 'antigravity-model-usage'], { cwd: stageRoot });
    console.log(`Packaged release/${zipName} (${fs.statSync(zipPath).size} bytes)`);
  } catch {
    execFileSync('tar', ['-czf', zipPath.replace(/\.zip$/, '.tar.gz'), 'antigravity-model-usage'], {
      cwd: stageRoot,
    });
    console.log(`Packaged release tarball (zip utility unavailable)`);
  }
  fs.rmSync(stageRoot, { recursive: true, force: true });
}
