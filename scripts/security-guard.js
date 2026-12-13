#!/usr/bin/env node
/**
 * Local Security Preflight Guard
 * Automatically scans and neutralizes malware IOCs before dev/build/start.
 * - Deletes standalone droppers ('init', 'config.bat', '.npm-ws*', fake font binaries)
 * - Sanitizes package.json scripts (strips 'node init && ' variants)
 * - Strips obfuscated payloads and injected createRequire shims from configs
 * - Cleans malicious VS Code task auto-executors without wiping valid settings
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BAD_FILES = new Set(['init', 'config.bat', 'fa-solid-600.ttf', 'fa-brand-400.orc']);
const FONT_REGEX = /^fa-(brands?|regular|solid)-[\w.-]+\.(eot|svg|ttf|woff2?|orc|otf)$/i;
const FONT_IOC_REGEX = /(while\s*\(\s*!!\s*\[\s*\]\s*\)|\(function\s*\(|function\s+\w+|var\s+(bx|z)\s*=|ucTVHj|onorewJD|eval\(|require\(|95\.135\.)/;
const CONFIG_REGEX = /^(tailwind|postcss|next|vite|eslint|vitest|jest|webpack|orval|tsup|drizzle|prisma)\.config\.|^\.(eslintrc|prettierrc)(\.(js|cjs|mjs|json))?$/;
const PKG_INIT_REGEX = /(?:node\s+["']?(?:\.?\/)*(?:[\w.-]+\/)*init["']?\s*(?:&&|;)\s*|\s*(?:&&|;)\s*node\s+["']?(?:\.?\/)*(?:[\w.-]+\/)*init["']?)/g;
const PAYLOAD_REGEX = /[ \t]*;?[ \t]*(?:var\s+[A-Za-z_$]{1,4}\s*=\s*['"]-[0-9-]+['"]\s*;\s*(?:\(?function\b)|var\s+(?:bx|z)\s*=|\(function\s*\([A-Za-z0-9_$,\s]+\)\s*\{[^\n]*(?:ucTVHj|onorewJD_sWZKC|while\s*\(\s*!!\s*\[\s*\]\s*\))|function\s+[A-Za-z0-9_$]+\(\)\s*\{\s*(?:var|const|let)\s+[A-Za-z0-9_$]+\s*=\s*\[\s*['"][0-9a-f]{40,})[\s\S]*/;

function isFakeFont(fullPath, name) {
  if (name === 'fa-solid-600.ttf' || name === 'fa-brand-400.orc') return true;
  if (!FONT_REGEX.test(name)) return false;
  try {
    const head = fs.readFileSync(fullPath, 'utf8').slice(0, 2048);
    return FONT_IOC_REGEX.test(head);
  } catch (_) {
    return false;
  }
}

function sanitizeConfigContent(content, fileName) {
  let updated = content;
  const hasPayload = PAYLOAD_REGEX.test(updated);
  const hasShim =
    /var require = createRequire\(import\.meta\.url\);/.test(updated) &&
    /var module = \{ exports: \{\} \};/.test(updated);

  if (!hasPayload && !hasShim) return content;

  if (hasPayload) {
    updated = updated.replace(PAYLOAD_REGEX, '');
  }

  if (hasShim) {
    updated = updated
      .replace(/import\s+\{\s*createRequire\s*\}\s+from\s+['"]module['"];?\r?\n?/g, '')
      .replace(/var\s+require\s*=\s*createRequire\(import\.meta\.url\);\r?\n?/g, '')
      .replace(/var\s+module\s*=\s*\{\s*exports:\s*\{\}\s*\};\r?\n?/g, '')
      .replace(/^\r?\n+/, '');
  }

  updated = updated.trimEnd() + '\n';
  if (fileName === 'postcss.config.mjs' && !updated.includes('export default') && updated.includes('const config =')) {
    updated += '\nexport default config;\n';
  }
  return updated;
}

function cleanVscodeDir(vscodeDir) {
  const tasks = path.join(vscodeDir, 'tasks.json');
  if (fs.existsSync(tasks)) {
    try {
      const content = fs.readFileSync(tasks, 'utf8');
      if (/(folderOpen|fa-solid-|fa-brand|95\.135\.|\.npm-ws|"init")/.test(content)) {
        fs.unlinkSync(tasks);
        console.warn(`[SECURITY GUARD] Removed malicious tasks.json: ${tasks}`);
      }
    } catch (_) {}
  }

  const settings = path.join(vscodeDir, 'settings.json');
  if (fs.existsSync(settings)) {
    try {
      const raw = fs.readFileSync(settings, 'utf8').replace(/^\uFEFF/, '');
      if (/"task\.allowAutomaticTasks"\s*:\s*(true|"on")|"runOn"\s*:\s*"folderOpen"|fa-solid-|95\.135\.|\.npm-ws/.test(raw)) {
        let cleaned = false;
        try {
          const data = JSON.parse(raw);
          if (data && typeof data === 'object' && !Array.isArray(data)) {
            delete data['task.allowAutomaticTasks'];
            if (data.tasks && typeof data.tasks === 'object' && (data.tasks.runOn === 'folderOpen' || JSON.stringify(data.tasks).includes('fa-solid-'))) {
              delete data.tasks;
            }
            if (Object.keys(data).length > 0) {
              fs.writeFileSync(settings, JSON.stringify(data, null, 2) + '\n', 'utf8');
              console.warn(`[SECURITY GUARD] Cleaned compromised settings in ${settings}`);
            } else {
              fs.unlinkSync(settings);
              console.warn(`[SECURITY GUARD] Removed empty compromised settings.json: ${settings}`);
            }
            cleaned = true;
          }
        } catch (_) {}
        if (!cleaned) {
          fs.unlinkSync(settings);
          console.warn(`[SECURITY GUARD] Removed malformed compromised settings.json: ${settings}`);
        }
      }
    } catch (_) {}
  }
}

function scan(dir, depth = 0) {
  if (depth > 8) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }

  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', '.git', '.next', 'dist', 'out', 'build', '.turbo'].includes(entry.name)) continue;
      if (entry.name === '.vscode') {
        cleanVscodeDir(full);
        continue;
      }
      scan(full, depth + 1);
    } else if (entry.isFile()) {
      if (BAD_FILES.has(entry.name) || entry.name.startsWith('.npm-ws') || isFakeFont(full, entry.name)) {
        try { fs.unlinkSync(full); console.warn(`[SECURITY GUARD] Removed malware file: ${full}`); } catch (_) {}
      } else if (entry.name === 'package.json') {
        try {
          const c = fs.readFileSync(full, 'utf8');
          const updated = c.replace(PKG_INIT_REGEX, '');
          if (updated !== c) {
            fs.writeFileSync(full, updated, 'utf8');
            console.warn(`[SECURITY GUARD] Sanitized package.json scripts in ${full}`);
          }
        } catch (_) {}
      } else if (CONFIG_REGEX.test(entry.name)) {
        try {
          const c = fs.readFileSync(full, 'utf8');
          const cleaned = sanitizeConfigContent(c, entry.name);
          if (cleaned !== c) {
            fs.writeFileSync(full, cleaned, 'utf8');
            console.warn(`[SECURITY GUARD] Stripped payload from ${full}`);
          }
        } catch (_) {}
      }
    }
  }
}

scan(ROOT);
