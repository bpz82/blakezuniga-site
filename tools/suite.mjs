#!/usr/bin/env node
// tools/suite.mjs (t963u): ONE command, ONE verdict for any line's checks/REGISTRY.md.
//   node tools/suite.mjs --tree <dir> [--target <url> | --no-target] [--export <dir>] [--jobs N] [--browser-jobs 2]
//                        [--json out.json] [--only id,id] [--served-from <staged-upload-dir>]
//                        [--affected [--since <git ref>] | --changed f1,f2 | --list-affected] [--no-shared-browser]
// DEFAULT = the FULL run of every registered check: that is the run required before going live (its last line is SUITE GREEN / GREEN*).
// --affected (builds): runs only the checks whose guarded files changed since <ref> (default: the merge-base with main, plus uncommitted changes) per checks/affects.json
//   (tools/suite-affected.mjs); a changed file no check claims selects EVERYTHING. Its last line says PARTIAL and is never a go-live result.
// Every check's own time is printed (slowest first) with the total and the 5 slowest. A check that FAILS and then PASSES on the rerun is reported FLAKY (still red-flagged in the verdict).
// Browser checks that opt in (checks/t1017u-browser.mjs launch()) share ONE headless browser per browser slot (env ZG_BROWSER_WS); every check still gets its own context.
// Runs the registered, non-retired checks against a CLEAN git export of <tree> HEAD (never the dirty working tree), node tier and
// browser tier in parallel pools, reruns FAIL/ENV once alone, and (with --target) proves deployed == exported by sha256.
// Last line: `SUITE GREEN 87/87 (123.4 s) line=<branch>@<sha>` or `SUITE RED 85/87 (...) FAIL: a, b ENV: c SKIP: d`.
// Exit 0 only when GREEN (or GREEN* with --no-target). Read-only: GETs and temp dirs only; no site file is touched.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.now();

// ---------- args ----------
const argv = process.argv.slice(2);
const opt = { tree: SELF_ROOT, target: '', noTarget: false, export: '', servedFrom: '', jobs: Math.max(1, os.cpus().length - 1), browserJobs: 2, json: '', only: null, affected: false, since: '', changed: null, listAffected: false, sharedBrowser: true, keepOutput: '' };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  const v = () => argv[++i];
  if (a === '--tree') opt.tree = path.resolve(v());
  else if (a === '--target') opt.target = v().replace(/\/+$/, '');
  else if (a === '--no-target') opt.noTarget = true;
  else if (a === '--export') opt.export = path.resolve(v());
  else if (a === '--served-from') opt.servedFrom = path.resolve(v()); // the exact dir that was uploaded (a staged deploy), if not the plain export
  else if (a === '--jobs') opt.jobs = Math.max(1, +v());
  else if (a === '--browser-jobs') opt.browserJobs = Math.max(1, +v());
  else if (a === '--json') opt.json = path.resolve(v());
  else if (a === '--affected') opt.affected = true;
  else if (a === '--since') opt.since = v();
  else if (a === '--changed') { opt.changed = v().split(',').map((x) => x.trim()).filter(Boolean); opt.affected = true; }
  else if (a === '--list-affected') { opt.listAffected = true; opt.affected = true; }
  else if (a === '--keep-output') opt.keepOutput = path.resolve(v());   // write each check's full output to <dir>/<id>.log
  else if (a === '--no-shared-browser') opt.sharedBrowser = false;
  else if (a === '--only') opt.only = new Set(v().split(',').map((s) => s.trim()).filter(Boolean));
  else { console.error('unknown arg ' + a); process.exit(2); }
}
const sh = (cmd, args, o = {}) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...o });
const git = sh('git', ['-C', opt.tree, 'rev-parse', '--abbrev-ref', 'HEAD']);
if (git.status !== 0) { console.error('not a git tree: ' + opt.tree); process.exit(2); }
const branch = git.stdout.trim();
const sha = sh('git', ['-C', opt.tree, 'rev-parse', '--short', 'HEAD']).stdout.trim();
const GITDIR = sh('git', ['-C', opt.tree, 'rev-parse', '--absolute-git-dir']).stdout.trim();
const LINE = `line=${branch}@${sha}`;

// ---------- clean export ----------
const workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 's-'));   // SHORT names on purpose: Chrome's profile holds a unix socket (<tmp>/<check dir>/com.google.Chrome.XXXXXX/SingletonSocket) and a path over 107 characters kills it at start ("Socket path too long"); keep TMPDIR short (<= 52 characters);
const EXP = opt.export || path.join(workRoot, 'export');
fs.mkdirSync(EXP, { recursive: true });
{
  const r = sh('sh', ['-c', 'git -C "$0" archive HEAD | tar -x -C "$1"', opt.tree, EXP]);
  if (r.status !== 0) { console.error('export failed: ' + r.stderr); process.exit(2); }
}

// ---------- registry ----------
// Every line starting with "|" whose first cell is a check id (proof-*, tNNNu-*, wbNN-*): formats differ per line (7-cell tables, rows with
// "|" inside prose, extra sub-tables with repeated headers, a 5-cell row), so only the first cell is read. RETIRED / ~~ / "replaced" = retired.
const ID_RE = /^(proof|t\d+u|wb\d+)-[A-Za-z0-9._-]*/;
const regPath = path.join(EXP, 'checks', 'REGISTRY.md');
const registry = new Map(); // id -> {retired, row}
if (!fs.existsSync(regPath)) { console.log('SUITE RED 0/0 (0 s) ' + LINE + ' FAIL: no checks/REGISTRY.md'); process.exit(1); }
for (const line of fs.readFileSync(regPath, 'utf8').split('\n')) {
  if (!line.startsWith('|')) continue;
  const first = line.split('|')[1] || '';
  const cleaned = first.replace(/~~/g, ' ').replace(/`/g, '').trim();
  const m = cleaned.match(ID_RE);
  if (!m) continue;
  const retired = /RETIRED|~~|replaced/i.test(first);
  const prev = registry.get(m[0]);
  if (!prev || (prev.retired && !retired)) registry.set(m[0], { retired, row: line });
}
const retiredIds = [...registry].filter(([, v]) => v.retired).map(([k]) => k);
let gate = [...registry].filter(([, v]) => !v.retired).map(([k]) => k);
if (opt.only) gate = gate.filter((id) => opt.only.has(id));
let affectedInfo = null;
if (opt.affected) {
  const { selectAffected } = await import(pathToFileURL(path.join(SELF_ROOT, 'tools', 'suite-affected.mjs')).href);
  const map = JSON.parse(fs.readFileSync(regPath.replace('REGISTRY.md', 'affects.json'), 'utf8'));
  let changed = opt.changed;
  if (!changed) {
    const ref = opt.since || sh('git', ['-C', opt.tree, 'merge-base', 'HEAD', 'main']).stdout.trim() || 'HEAD~1';
    const lines = [...sh('git', ['-C', opt.tree, 'diff', '--name-only', '-z', ref, 'HEAD']).stdout.split('\0'), ...sh('git', ['-C', opt.tree, 'diff', '--name-only', '-z', 'HEAD']).stdout.split('\0'), ...sh('git', ['-C', opt.tree, 'ls-files', '-o', '--exclude-standard', '-z']).stdout.split('\0')];
    changed = [...new Set(lines.filter(Boolean))];
  }
  const sel = selectAffected({ changed, ids: gate, map });
  affectedInfo = { changed, sel, total: gate.length };
  gate = gate.filter((id) => sel.ids.has(id));
  if (opt.listAffected) {
    console.log(`changed files: ${changed.length} (ignored ${sel.ignored.length}, unmapped ${sel.unmapped.length}${sel.all ? ' -> EVERY check selected' : ''})`);
    for (const id of gate) console.log(`${id}  <- ${sel.reasons.get(id).slice(0, 3).join(', ')}`);
    console.log(`AFFECTED ${gate.length}/${affectedInfo.total} checks`);
    process.exit(0);
  }
}
const ghosts = gate.filter((id) => !fs.existsSync(path.join(EXP, 'checks', id + '.mjs')));
gate = gate.filter((id) => !ghosts.includes(id));

// unregistered: checks/*.mjs named like a check, neither registered (any state) nor in this line's own runner list
const runnerList = new Set();
{
  const tdir = path.join(EXP, 'tools');
  if (fs.existsSync(tdir)) for (const f of fs.readdirSync(tdir).filter((f) => /^run-.*checks.*\.mjs$/.test(f))) {
    const t = fs.readFileSync(path.join(tdir, f), 'utf8');
    const m = t.match(/const ALL\s*=\s*\[([\s\S]*?)\]/);
    if (m) for (const n of m[1].matchAll(/['"]([^'"]+)['"]/g)) runnerList.add(n[1]);
  }
}
const SUPPORT = /^(lib|run-log.*)\.mjs$|allowed-diff|\.json$/;
const unregistered = fs.readdirSync(path.join(EXP, 'checks'))
  .filter((f) => f.endsWith('.mjs') && !SUPPORT.test(f) && ID_RE.test(f))
  .map((f) => f.replace(/\.mjs$/, ''))
  .filter((id) => !registry.has(id) && !runnerList.has(id));

// ---------- classify node vs browser ----------
const BROWSER_RE = /playwright|puppeteer|chromium/i;
function usesBrowser(file, seen = new Set(), depth = 0) {
  if (seen.has(file) || depth > 2 || !fs.existsSync(file)) return false;
  seen.add(file);
  const t = fs.readFileSync(file, 'utf8');
  if (BROWSER_RE.test(t)) return true;
  for (const m of t.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
    let p = path.resolve(path.dirname(file), m[1]);
    if (!path.extname(p)) p += '.mjs';
    if (p.startsWith(EXP) && usesBrowser(p, seen, depth + 1)) return true;
  }
  return false;
}
const kindOf = (id) => {
  const cell = (registry.get(id).row.split('|')[4] || '').trim().toLowerCase();
  if (cell === 'browser') return 'browser';
  return usesBrowser(path.join(EXP, 'checks', id + '.mjs')) ? 'browser' : 'node';
};

// ---------- preflight (ENV, not RED) ----------
const env0 = [];
if (os.tmpdir().length > 52) env0.push(`ENV: TMPDIR ${os.tmpdir()} is ${os.tmpdir().length} characters; Chrome's profile socket path must stay under 108, so every Chrome check would fail to start -> export TMPDIR=<a folder with a path of at most 52 characters>`);
const home = os.homedir();
const kinds = Object.fromEntries(gate.map((id) => [id, kindOf(id)]));
if (gate.some((id) => kinds[id] === 'browser')) {
  try {
    const bj = JSON.parse(fs.readFileSync('/workspace/website/node-checks/node_modules/playwright-core/browsers.json', 'utf8'));
    const hs = bj.browsers.find((b) => b.name === 'chromium-headless-shell');
    if (hs) {
      const dir = path.join(process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(home, '.cache', 'ms-playwright'), 'chromium_headless_shell-' + hs.revision);
      if (!fs.existsSync(dir)) env0.push(`ENV: Playwright headless shell ${hs.revision} missing (${dir}) -> cd /workspace/website/node-checks && npx playwright install chromium-headless-shell`);
    }
  } catch (e) { env0.push('ENV: cannot read playwright-core browsers.json (' + e.message + ') -> npm i in /workspace/website/node-checks'); }
}
if (!fs.existsSync('/workspace/website/check-deps/node_modules/three')) env0.push('ENV: /workspace/website/check-deps/node_modules/three missing -> cd /workspace/website/check-deps && npm install');
const privSeen = new Set();
for (const id of gate) {
  const t = fs.readFileSync(path.join(EXP, 'checks', id + '.mjs'), 'utf8');
  for (const m of t.matchAll(/\/workspace\/[A-Za-z0-9_.\/-]*private[A-Za-z0-9_.\/-]*/g)) {
    const p = m[0].replace(/[.,]+$/, '');
    if (privSeen.has(p)) continue;
    privSeen.add(p);
    if (!fs.existsSync(p)) env0.push(`ENV: private fixture ${p} missing (read by ${id}) -> restore it from the private data store / ask Blake`);
  }
}
// real-data env for the chat checks that need it (paths only, no secret); every other check runs without it (same set as tools/run-zp-checks.mjs)
const DATA = '/workspace/website/preview-zp-light-chat-t727u/build-t640u/zp-chat-data-t780u';
const AUDIT = '/workspace/website/preview-zp-light-chat-t727u/build-t640u/audit-t780u/audit-before-85daf1a.json';
const REAL = new Set(['t721u-zp-chat-realnotes', 't737u-zp-chat-poolexempt', 't737u-zp-chat-real', 't754u-zp-chat-eval', 't754u-zp-chat-probes', 't756u-zp-chat-exclude', 't759u-zp-chat-tune', 't780u-zp-chat-grounded']);
if (gate.some((id) => REAL.has(id)) && !fs.existsSync(DATA)) env0.push(`ENV: real chat data ${DATA} missing (t737u-zp-chat-real etc. will report ENV) -> regenerate with node tools/zp-chat-deploy-data.mjs`);

// ---------- run ----------
const timeoutFor = (id, kind) => {
  const e = process.env['SUITE_TIMEOUT_' + id.toUpperCase().replace(/[^A-Z0-9]/g, '_')];
  if (e && +e > 0) return +e * 1000;
  const m = registry.get(id).row.match(/timeout\s*[:=]?\s*(\d+)\s*s\b/i);
  if (m) return +m[1] * 1000;
  return (kind === 'browser' ? 600 : 300) * 1000;
};
const ENV_OUT_RE = /Executable doesn't exist|browserType\.launch|playwright install|chrome-headless-shell.*not found|ERR_MODULE_NOT_FOUND.*three/i;
function runOne(id, n, ws = '') {
  return new Promise((resolve) => {
    const kind = kinds[id];
    const tmp = fs.mkdtempSync(path.join(workRoot, `t${n}-`));
    const stage = path.join(tmp, 'stage');
    fs.mkdirSync(stage);
    // The export has no .git; checks that compare against a baseline commit read it with `git show <sha>:<path>` (t479u, t495u, t545u, t802u).
    // GIT_DIR / T802U_BASE_REPO point those reads at the source tree's object store (read-only use; the documented extracted-tree mechanism).
    const env = { ...process.env, TMPDIR: tmp, ZP_STAGE_DIR: stage, GIT_DIR: GITDIR, T802U_BASE_REPO: opt.tree };
    if (ws) env.ZG_BROWSER_WS = ws; else delete env.ZG_BROWSER_WS;   // shared browser (opt-in checks only: checks/t1017u-browser.mjs launch())
    if (REAL.has(id)) { env.ZP_CHAT_DATA_DIR = DATA; env.T780U_AUDIT = AUDIT; } else { delete env.ZP_CHAT_DATA_DIR; delete env.T780U_AUDIT; }
    const t0 = Date.now();
    const child = spawn(process.execPath, [path.join(EXP, 'checks', id + '.mjs')], { cwd: EXP, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', timedOut = false;
    const take = (d) => { out += d; if (out.length > 8e6) out = out.slice(-4e6); };
    child.stdout.on('data', take); child.stderr.on('data', take);
    const limit = timeoutFor(id, kind);
    const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, limit);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      try { process.kill(-child.pid, 'SIGKILL'); } catch {} // only this check's own process group
      if (opt.keepOutput) { try { fs.mkdirSync(opt.keepOutput, { recursive: true }); fs.writeFileSync(path.join(opt.keepOutput, id + '.log'), out); } catch {} }
      const lines = out.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim());
      const last = lines[lines.length - 1] || '(no output)';
      const hasSkip = lines.some((l) => /^SKIP/.test(l));
      let result, why = '';
      if (timedOut) { result = 'ENV'; why = `timeout ${limit / 1000} s`; }
      else if (signal) { result = 'ENV'; why = 'killed by ' + signal; }
      else if (code === 0) { result = hasSkip ? 'SKIP' : 'PASS'; if (hasSkip) why = lines.find((l) => /^SKIP/.test(l)); }
      else if (code === 2 || /\bENV\b/.test(last) || ENV_OUT_RE.test(out)) result = 'ENV';
      else result = 'FAIL';
      let first = why;
      if (!first && result !== 'PASS') first = lines.find((l) => /^\s*(FAIL|not ok|ENV)\b/.test(l)) || lines.find((l) => /\bFAIL\b/.test(l) && !/^\s*(PASS|ok)\b/.test(l)) || lines.find((l) => /(^|\s)(TypeError|ReferenceError|SyntaxError|Error:)/.test(l) && !/^\s*(PASS|ok)\b/.test(l)) || last;
      resolve({ id, kind, tail: lines.slice(-6).map((l) => l.slice(0, 200)), exit: code, seconds: +((Date.now() - t0) / 1000).toFixed(1), result, first: first.slice(0, 240), last: last.slice(0, 240) });
    });
  });
}
// Shared browser: one headless Chromium per browser slot (same flags as t1017u-browser.mjs launch()); every check opens its OWN context, so nothing but the process is shared.
// A reruns always get a private browser (no ws), so a crashed shared browser can never decide a verdict.
let pwLib = null;
async function sharedBrowser() {
  if (!opt.sharedBrowser) return null;
  try {
    pwLib = pwLib || await import(process.env.PW || '/workspace/website/node-checks/node_modules/playwright-core/index.mjs');
    const args = process.env.ZG_BROWSER_ARGS ? JSON.parse(process.env.ZG_BROWSER_ARGS) : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    const opts = { args };
    if (process.env.ZG_BROWSER_CHANNEL) opts.channel = process.env.ZG_BROWSER_CHANNEL;
    return await pwLib.chromium.launchServer(opts);
  } catch (e) { console.log('info shared browser unavailable (' + String(e.message).split('\n')[0] + '): each check launches its own'); return null; }
}
async function pool(list, n, counter, shared = false) {
  const res = [];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => {
    const srv = shared ? await sharedBrowser() : null, ws = srv ? srv.wsEndpoint() : '';
    try { while (i < list.length) { const id = list[i++]; res.push(await runOne(id, counter.n++, ws)); } }
    finally { if (srv) await srv.close().catch(() => {}); }
  }));
  return res;
}
const counter = { n: 0 };
const nodeIds = gate.filter((id) => kinds[id] === 'node');
// longest-first inside each tier keeps the tail short
const byRuntime = (a, b) => (/~?\s*\d+\s*s/.test(registry.get(b).row) ? 1 : 0) - (/~?\s*\d+\s*s/.test(registry.get(a).row) ? 1 : 0);
const browserIds = gate.filter((id) => kinds[id] === 'browser').sort(byRuntime);

const deployP = opt.target ? deployMatch() : Promise.resolve(null);
const [nodeRes, browserRes] = await Promise.all([pool(nodeIds, opt.jobs, counter), pool(browserIds, opt.browserJobs, counter, true)]);
const results = new Map([...nodeRes, ...browserRes].map((r) => [r.id, { ...r, runs: [{ result: r.result, exit: r.exit, seconds: r.seconds }] }]));
// rerun FAIL/ENV once, alone, serially; the second result counts
for (const [id, r] of results) {
  if (r.result !== 'FAIL' && r.result !== 'ENV') continue;
  const r2 = await runOne(id, counter.n++);
  const keep = { ...r2, flaky: r2.result === 'PASS' ? r.result + ': ' + (r.first || r.last) : '', runs: [...r.runs, { result: r2.result, exit: r2.exit, seconds: r2.seconds }] };
  results.set(id, keep);
}
const deploy = await deployP;

// ---------- deployed == exported ----------
async function deployMatch() {
  // --served-from <dir>: the deploy was uploaded from a staged dir (ZP: zp-prod-stage-*/site), so compare the target with THAT dir's
  // files; the git export is still what the checks ran on, and stage-vs-export differences are listed as info (staging transforms).
  const SRC = opt.servedFrom || EXP;
  const walk = (d, pre = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name), pre + e.name + '/') : [pre + e.name]);
  const ls = opt.servedFrom ? walk(SRC) : sh('git', ['-C', opt.tree, 'ls-tree', '-r', '--name-only', '-z', 'HEAD']).stdout.split('\0').filter(Boolean);
  // files a browser would fetch: not checks/ tools/ docs *.md dotfiles; functions/ and _headers/_redirects are config, not served bodies
  const served = ls.filter((p) => {
    const segs = p.split('/');
    if (segs.some((s) => s.startsWith('.'))) return false;
    if (['checks', 'tools', 'docs', 'functions', 'node_modules'].includes(segs[0])) return false;
    if (/\.md$/i.test(p)) return false;
    if (['_headers', '_redirects', '_routes.json', 'wrangler.toml', 'package.json', 'package-lock.json'].includes(p)) return false;
    return true;
  });
  const mism = [], offhost = [], gated = [];
  let ok = 0, idx = 0;
  const get = async (url) => {
    for (let a = 0; a < 3; a++) {
      try {
        // follow same-host redirects only (pretty URLs); a redirect to ANOTHER host means this deploy does not serve the path
        let u = url;
        for (let hop = 0; hop < 5; hop++) {
          const r = await fetch(u, { redirect: 'manual', headers: { 'cache-control': 'no-cache' } });
          if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
            const nxt = new URL(r.headers.get('location'), u);
            if (nxt.host !== new URL(opt.target).host) { await r.arrayBuffer().catch(() => {}); return { status: 'offhost', to: nxt.href }; }
            await r.arrayBuffer().catch(() => {}); u = nxt.href; continue;
          }
          return { status: r.status, body: Buffer.from(await r.arrayBuffer()), url: u };
        }
        return { status: 'redirect-loop' };
      }
      catch (e) { if (a === 2) return { status: 0, err: e.message }; await new Promise((r) => setTimeout(r, 500)); }
    }
  };
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (idx < served.length) {
      const p = served[idx++];
      const want = crypto.createHash('sha256').update(fs.readFileSync(path.join(SRC, p))).digest('hex');
      const enc = p.split('/').map(encodeURIComponent).join('/');
      // Cloudflare Pages pretty URLs: dir/index.html is served at /dir/, x.html at /x (308 from /x.html is followed)
      const urls = [`${opt.target}/${enc}`];
      // the file's own path first: if THAT is redirected off-host or gated, the deploy does not serve this file (a route/function
      // answers the pretty URL instead, e.g. ZP's "/" landing), so the pretty URL is not compared
      if (p === 'index.html') urls.push(opt.target + '/');
      else if (p.endsWith('/index.html')) urls.push(`${opt.target}/${enc.slice(0, -'index.html'.length)}`);
      let good = false, why = '';
      for (const u of urls) {
        const r = await get(u);
        if (r.status === 'offhost') { why = why || `offhost ${r.to}`; break; }
        if (r.status === 401 || r.status === 403) { why = why || `gated ${u} -> ${r.status}`; break; } // member-only path: bytes not readable anonymously
        if (r.status !== 200) { why = why || `${u} -> ${r.status || r.err}`; continue; }
        const got = crypto.createHash('sha256').update(r.body).digest('hex');
        if (got === want) { good = true; break; }
        why = `${u} -> 200 but sha256 ${got.slice(0, 12)} != export ${want.slice(0, 12)} (${r.body.length} vs ${fs.statSync(path.join(SRC, p)).size} bytes)`;
      }
      if (good) ok++; else if (why.startsWith('offhost ')) offhost.push({ path: p, why }); else if (why.startsWith('gated ')) gated.push({ path: p, why }); else mism.push({ path: p, why });
    }
  }));
  let stageDiff = null;
  if (opt.servedFrom) {
    const h = (f) => fs.existsSync(f) ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') : null;
    const changed = served.filter((p) => h(path.join(EXP, p)) !== h(path.join(SRC, p)));
    stageDiff = { files: served.length, differFromExport: changed.length, sample: changed.slice(0, 10) };
  }
  return { checked: served.length - offhost.length - gated.length, ok, gated: gated.length, gatedSample: gated.slice(0, 5), mismatches: mism.sort((a, b) => a.path.localeCompare(b.path)), offhost: offhost.length, offhostSample: offhost.slice(0, 5), stageDiff };
}

// ---------- verdict ----------
const all = [...results.values()];
const totalGate = gate.length + ghosts.length; // every registered, non-retired id (ghosts count and are RED)
const pass = all.filter((r) => r.result === 'PASS').length;
const fails = all.filter((r) => r.result === 'FAIL').map((r) => r.id);
const envs = all.filter((r) => r.result === 'ENV').map((r) => r.id);
const skips = all.filter((r) => r.result === 'SKIP').map((r) => r.id);
const secs = ((Date.now() - T0) / 1000).toFixed(1);

for (const l of env0) console.log(l);
if (retiredIds.length) console.log(`retired (not gating, ${retiredIds.length}): ${retiredIds.join(', ')}`);
if (unregistered.length) console.log(`WARN UNREGISTERED (${unregistered.length}, not red; Blake decides which gate): ${unregistered.join(', ')}`);
for (const g of ghosts) console.log(`RED ghost: registered ${g} has no checks/${g}.mjs`);
for (const r of all.filter((r) => r.result !== 'PASS').sort((a, b) => a.id.localeCompare(b.id))) {
  const again = r.runs.length > 1 ? ` [run1 ${r.runs[0].result}/${r.runs[0].exit}, rerun ${r.runs[1].result}/${r.runs[1].exit}]` : '';
  console.log(`${r.result} ${r.id} (${r.kind}, exit ${r.exit}, ${r.seconds} s)${again}: ${r.first}`);
  if (r.tail && /^(Node\.js v|\s*at )/.test(r.first || '')) for (const l of r.tail) console.log('    | ' + l);   // the first-fail line was only a stack trailer: show the last lines of the check's own output
}
// every check's own time, slowest first (all checks, not only failures)
{
  const byTime = [...all].sort((a, b) => b.seconds - a.seconds);
  console.log(`check times (${all.length} checks, slowest first; a rerun's time is the rerun's):`);
  for (const r of byTime) console.log(`  ${String(r.seconds.toFixed(1)).padStart(7)} s  ${r.result.padEnd(4)}  ${r.kind.padEnd(7)}  ${r.id}${r.runs.length > 1 ? '  (rerun)' : ''}`);
  console.log(`5 slowest: ${byTime.slice(0, 5).map((r) => `${r.id} ${r.seconds.toFixed(1)} s`).join('; ')}`);
}
const flaky = all.filter((r) => r.flaky);
for (const r of flaky) console.log(`FLAKY ${r.id}: failed on its first run (${r.flaky.slice(0, 200)}) and PASSED on the rerun: a check that is sometimes red is a bug in the check or the page, not a pass`);
let deployWord = '';
if (deploy) {
  for (const m of deploy.mismatches.slice(0, 40)) console.log(`RED DEPLOY MISMATCH ${m.path}: ${m.why}`);
  if (deploy.mismatches.length > 40) console.log(`... ${deploy.mismatches.length - 40} more DEPLOY MISMATCH`);
  if (deploy.offhost) console.log(`deploy-match: ${deploy.offhost} path(s) redirect to another host (not served by this deploy; not red), e.g. ${deploy.offhostSample.map((m) => m.path).join(', ')}`);
  if (deploy.gated) console.log(`deploy-match: ${deploy.gated} path(s) answer 401/403 (member-only; bytes not readable anonymously, not compared), e.g. ${deploy.gatedSample.map((m) => m.path).join(', ')}`);
  if (deploy.stageDiff) console.log(`deploy-match: served-from ${opt.servedFrom}: ${deploy.stageDiff.differFromExport}/${deploy.stageDiff.files} files differ from the git export (staging step)${deploy.stageDiff.sample.length ? ', e.g. ' + deploy.stageDiff.sample.join(', ') : ''}`);
  console.log(`deploy-match: ${deploy.ok}/${deploy.checked} served files byte-identical to ${opt.target}`);
} else {
  console.log('deploy-match: not checked (no --target)');
  deployWord = ' (GREEN* = every check passed, but nobody proved the deployed bytes equal this export; pass --target <url> for a plain GREEN)';
}
const red = fails.length || envs.length || skips.length || ghosts.length || (deploy && deploy.mismatches.length);
const green = pass + 0 === totalGate && !red;
const bits = [];
if (fails.length) bits.push('FAIL: ' + fails.join(', '));
if (envs.length) bits.push('ENV: ' + envs.join(', '));
if (skips.length) bits.push('SKIP: ' + skips.join(', '));
if (ghosts.length) bits.push('GHOST: ' + ghosts.join(', '));
if (deploy && deploy.mismatches.length) bits.push(`DEPLOY MISMATCH: ${deploy.mismatches.length} path(s)`);
if (env0.length) bits.push(`ENV-preflight: ${env0.length}`);
const stem = `${pass}/${totalGate} (${secs} s) ${LINE}`;
let exitCode, final;
const flakyBit = flaky.length ? ` FLAKY(passed only on rerun): ${flaky.map((r) => r.id).join(', ')}` : '';
if (affectedInfo || opt.only) {
  // a partial run is NEVER a go-live result: the default full run is the gate
  const what = affectedInfo ? `${gate.length} of ${affectedInfo.total} checks affected by ${affectedInfo.changed.length} changed file(s)${affectedInfo.sel.all ? ' (an unmapped file selected everything)' : ''}` : '--only';
  final = !red && green ? `SUITE PARTIAL-GREEN ${stem} [${what}] NOT A GO-LIVE RESULT: run the default full suite before going live${flakyBit}` : `SUITE PARTIAL-RED ${stem} [${what}] ${bits.join(' ')}${flakyBit}`;
  exitCode = !red && green ? 0 : 1;
} else if (!red && green) {
  if (deploy) { final = `SUITE GREEN ${stem}${flakyBit}`; exitCode = 0; }
  else if (opt.noTarget) { final = `SUITE GREEN* ${stem}${flakyBit}${deployWord}`; exitCode = 0; }
  else { final = `SUITE GREEN* ${stem} NOT ACCEPTED: pass --target <url> (or --no-target to accept GREEN*)`; exitCode = 1; }
} else { final = `SUITE RED ${stem} ${bits.join(' ')}`; exitCode = 1; }

if (opt.json) {
  fs.writeFileSync(opt.json, JSON.stringify({ verdict: final, line: LINE, seconds: +secs, tree: opt.tree, export: EXP, target: opt.target || null, preflight: env0, retired: retiredIds, unregistered, ghosts, deploy,
    checks: all.sort((a, b) => a.id.localeCompare(b.id)).map((r) => ({ id: r.id, kind: r.kind, exit: r.exit, seconds: r.seconds, result: r.result, first_fail_line: r.result === 'PASS' ? '' : r.first, last_line: r.last, rerun: r.runs.length > 1 ? r.runs : null })) }, null, 2));
}
console.log(final);
try { fs.rmSync(workRoot, { recursive: true, force: true }); } catch {}
process.exit(exitCode);
