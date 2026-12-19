#!/usr/bin/env node
// scripts/check-fast.mjs - FAST check (Dec 19 2026 overhaul, Blake approved).
// < 5 s, $0, local CPU only: no browser, no network, no Runpod.
//   1. the 12 Node modularity / contract checks (Step 1 + Step 2 fast set from the Dec 19 audit)
//   2. JS syntax: every site .js/.mjs file + every inline <script> in the site .html files
//   3. referenced assets: every local file referenced by index.html, the site modules and CSS exists
//   4. secrets scan: no leaked API keys / tokens / private keys / passwords in tracked files
// Usage: node scripts/check-fast.mjs      Exit 0 = PASS, 1 = FAIL.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = process.hrtime.bigint();
const secs = () => Number(process.hrtime.bigint() - T0) / 1e9;
const results = [];
const record = (name, ok, detail) => { results.push({ name, ok, detail }); };

// ---------- 1. the 12 Node checks ----------
const NODE_CHECKS = [
  // Step 1 - modularity guard
  't640u-module-boundaries', 't1017u-frame-gates', 't1017u-place-cache', 't1017u-guitar-merge',
  't965u-amp-texture-retry', 't857u-early-compile-isolation',
  // Step 2 - fast Node non-regression guard
  't1017u-walk-help-starts', 't1017u-test-link-return', 't970u-intro-seen', 't623u-slow-layout-panel',
  't641u-amp-walk-tilt', 't1003u-photo-cuts',
];
function runCheck(id) {
  return new Promise((resolve) => {
    const t = process.hrtime.bigint();
    const p = spawn(process.execPath, [path.join(ROOT, 'checks', id + '.mjs')], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    p.on('error', (e) => resolve({ id, code: -1, out: String(e), s: 0 }));
    p.on('close', (code) => resolve({ id, code, out, s: Number(process.hrtime.bigint() - t) / 1e9 }));
  });
}

// ---------- helpers ----------
const SKIP_DIRS = new Set(['checks', 'tools', 'scripts', 'node_modules', '.git', '.scratch']);
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(path.relative(ROOT, p))) walk(p, out); }
    else out.push(path.relative(ROOT, p));
  }
  return out;
}
const siteFiles = walk(ROOT);

// ---------- 2. syntax ----------
function syntaxOf(code, kind) {
  try {
    if (kind === 'classic') { try { new vm.Script(code); return null; } catch (e) { if (!/import|export/.test(e.message)) return e.message; } }
    new vm.SourceTextModule(code);
    return null;
  } catch (e) { return e.message; }
}
function checkSyntax() {
  const bad = []; let n = 0;
  for (const f of siteFiles) {
    if (!/\.(m?js)$/.test(f)) continue;
    n++;
    const err = syntaxOf(fs.readFileSync(path.join(ROOT, f), 'utf8'), f.endsWith('.mjs') ? 'module' : 'auto');
    if (err) bad.push(`${f}: ${err}`);
  }
  for (const f of siteFiles.filter((f) => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    let i = 0;
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      const attrs = m[1];
      if (/\bsrc\s*=/.test(attrs)) continue;
      const type = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || '';
      if (type && !/^(module|text\/javascript|application\/javascript)$/i.test(type)) continue; // ld+json etc.
      i++; n++;
      const err = syntaxOf(m[2], type === 'module' ? 'module' : 'classic');
      if (err) bad.push(`${f} inline script #${i}: ${err}`);
    }
  }
  record('syntax', bad.length === 0, bad.length ? bad.join('; ') : `${n} JS files / inline scripts parse`);
}

// ---------- 3. referenced assets ----------
function stripComments(txt) {
  return txt.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"\\])\/\/[^\n]*/g, (m, p1) => p1);
}
const ASSET_EXT = /\.(?:m?js|css|json|jsonld|jpe?g|png|webp|gif|svg|ico|avif|woff2?|ttf|otf|mp3|mp4|webm|glb|gltf|wasm|xml|txt)$/i;
function isLocal(ref) {
  if (!ref) return false;
  ref = ref.trim();
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) return false; // http:, data:, mailto:, //cdn, #frag
  if (/[${}<>*\s]/.test(ref)) return false; // template / placeholder
  return ASSET_EXT.test(ref.split(/[?#]/)[0]);
}
function exists(p) { try { return fs.statSync(p).isFile(); } catch { return false; } }
function checkAssets() {
  const missing = []; let n = 0;
  const test = (from, ref, bases) => {
    if (!isLocal(ref)) return;
    n++;
    const clean = decodeURIComponent(ref.trim().split(/[?#]/)[0]);
    const cands = clean.startsWith('/') ? [path.join(ROOT, clean)] : bases.map((b) => path.resolve(ROOT, b, clean));
    if (!cands.some(exists)) missing.push(`${from} -> ${ref}`);
  };
  for (const f of siteFiles) {
    const ext = path.extname(f).toLowerCase();
    if (!['.html', '.js', '.mjs', '.css'].includes(ext)) continue;
    const dir = path.dirname(f);
    const txt = stripComments(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    const skinBase = (txt.match(/\bbase:\s*['"]([^'"]+)['"]/) || [])[1];
    if (ext === '.html') {
      for (const m of txt.matchAll(/\b(?:src|href|poster)\s*=\s*["']([^"']+)["']/gi)) test(f, m[1], [dir, '.']);
      for (const m of txt.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/gi)) for (const part of m[1].split(',')) test(f, part.trim().split(/\s+/)[0], [dir, '.']);
    }
    if (ext === '.css' || ext === '.html') {
      for (const m of txt.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) test(f, m[1], [dir, '.']);
    }
    if ((ext === '.js' || ext === '.mjs' || ext === '.html') && f !== 'shared/models.js') { // shared/models.js is a data list for the Node checks, not loaded by the site
      // import / export ... from '...', import('...'), new URL('...', import.meta.url)
      for (const m of txt.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*|new\s+URL\(\s*)["']([^"']+)["']/g)) test(f, m[1], [dir]);
      // other quoted asset paths: resolved against the file's folder, the site root, or assets/
      for (const m of txt.matchAll(/["'`]([^"'`\n]+)["'`]/g)) {
        const ref = m[1];
        if (!isLocal(ref) || /^(?:\.{1,2}\/|\/)/.test(ref) === false && !ref.includes('/') && !/\.(?:m?js|css)$/i.test(ref) && !ASSET_EXT.test(ref)) continue;
        if (!isLocal(ref)) continue;
        n++;
        const clean = ref.split(/[?#]/)[0];
        const cands = clean.startsWith('/') ? [path.join(ROOT, clean)] : [path.resolve(ROOT, dir, clean), path.resolve(ROOT, clean), path.resolve(ROOT, 'assets', clean), ...(skinBase ? [path.resolve(ROOT, skinBase, clean)] : [])];
        if (!cands.some(exists)) missing.push(`${f} -> ${ref}`);
      }
    }
  }
  // Browsers always request /favicon.ico; it must exist or every visit logs a 404.
  n++;
  if (!exists(path.join(ROOT, 'favicon.ico'))) missing.push('/ -> favicon.ico (browsers request it on every visit)');
  record('assets', missing.length === 0, missing.length ? [...new Set(missing)].join('; ') : `${n} local references resolve, favicon.ico present`);
}

// ---------- 4. secrets ----------
const SECRET_PATTERNS = [
  ['private key block', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ['GitHub fine-grained PAT', /\bgithub_pat_[A-Za-z0-9_]{30,}/],
  ['OpenAI/OpenRouter-style key', /\bsk-(?:or-v1-|proj-|ant-)?[A-Za-z0-9_-]{24,}/],
  ['AWS access key id', /\bAKIA[0-9A-Z]{16}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['Stripe live secret', /\b[sr]k_live_[A-Za-z0-9]{16,}/],
  ['Cloudflare/Brevo style key assignment', /\b(?:api[_-]?key|secret|password|passwd|token)\b\s*[:=]\s*["'][A-Za-z0-9_\-+/=]{20,}["']/i],
];
function checkSecrets() {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT }).toString().split('\0').filter(Boolean);
  const hits = []; let n = 0;
  for (const f of tracked) {
    if (/\.(?:webp|jpe?g|png|gif|ico|woff2?|ttf|otf|mp3|mp4|webm|glb|wasm|pdf|zip)$/i.test(f)) continue;
    if (f === 'scripts/check-fast.mjs') continue; // holds the patterns themselves
    let buf; try { buf = fs.readFileSync(path.join(ROOT, f)); } catch { continue; }
    if (buf.includes(0)) continue;
    n++;
    const txt = buf.toString('utf8');
    for (const [name, re] of SECRET_PATTERNS) {
      const m = txt.match(re);
      if (m) hits.push(`${f}: ${name}`);
    }
  }
  const badNames = tracked.filter((f) => /(^|\/)(?:\.env(?:\..*)?|\.secrets|.*\.pem|id_rsa)$/.test(f));
  for (const f of badNames) hits.push(`${f}: secret-looking file is tracked`);
  record('secrets', hits.length === 0, hits.length ? hits.join('; ') : `${n} tracked text files scanned, no secrets found`);
}

// ---------- run ----------
const checksP = Promise.all(NODE_CHECKS.map(runCheck));
checkSyntax();
checkAssets();
checkSecrets();
const checks = await checksP;
let pass = 0;
for (const c of checks) {
  const ok = c.code === 0;
  if (ok) pass++;
  const last = c.out.trim().split('\n').filter(Boolean).pop() || '';
  console.log(`  ${ok ? 'PASS' : 'FAIL'} ${c.id} (${c.s.toFixed(2)} s)${ok ? '' : '  ' + last.slice(0, 300)}`);
}
record('node-checks', pass === NODE_CHECKS.length, `${pass}/${NODE_CHECKS.length} passed`);
for (const r of results.filter((r) => r.name !== 'node-checks')) console.log(`  ${r.ok ? 'PASS' : 'FAIL'} ${r.name}: ${r.detail}`);
const allOk = results.every((r) => r.ok);
const t = secs();
console.log(`FAST ${allOk ? 'PASS' : 'FAIL'}  node checks ${pass}/${NODE_CHECKS.length}  (${t.toFixed(2)} s)`);
process.exit(allOk && t < 5 ? 0 : 1);
