#!/usr/bin/env node
// tools/stage-zp-chat-verify.mjs <out-dir> (t721u) — checks a staged ZP chat deploy layout. Node only, no network,
// deploys nothing. Called by tools/stage-zp-chat-preview.sh; also run by checks/t721u-zp-chat.mjs.
// 1. Layout: the function, shared modules, index and wrangler config exist beside each other.
// 2. Bundle: the local esbuild (ZP_ESBUILD_DIR, default /workspace/website/chat-tools-t721u) bundles
//    <out>/functions/api/zp-chat.js. Any unresolved import fails the build.
//    Bundle must not contain a key value (gsk_ followed by key characters) nor a bare GROQ (the NAME GROQ_API_KEY is fine).
// 3. Notes stay out of site/: no passage of the index (length >= 60 chars) appears in any file under <out>/site.
// Output: counts and file names only. Exit 0 = PASS, 1 = FAIL, 2 = usage.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const out = process.argv[2];
if (!out) { console.error('usage: stage-zp-chat-verify.mjs <out-dir>'); process.exit(2); }
const root = path.resolve(out);
const fails = [];
const ok = (msg) => console.log(`PASS ${msg}`);
const bad = (msg) => { fails.push(msg); console.log(`FAIL ${msg}`); };

// 1. layout
const need = [
  'functions/api/zp-chat.js',
  'shared/zp-chat-contract.js', 'shared/zp-chat-persona.js', 'shared/zp-chat-retrieval.js',
  'shared/zp-chat-setanswers.js', 'shared/zp-chat-engines.js', 'shared/zp-chat-limits.js', 'shared/zp-chat-gate.js',
  'zp-chat-data/notes-index.json', 'wrangler.jsonc', 'site/index.html',
];
for (const f of need) (fs.existsSync(path.join(root, f)) ? ok(`layout ${f}`) : bad(`layout missing ${f}`));

// 2. bundle
const dir = process.env.ZP_ESBUILD_DIR || '/workspace/website/chat-tools-t721u';
let esbuild = null;
try {
  const req = createRequire(path.join(dir, 'package.json'));
  esbuild = req(req.resolve('esbuild'));
} catch (e) {
  bad(`esbuild not loadable from ${dir}`);
}
if (esbuild) {
  try {
    const res = await esbuild.build({
      entryPoints: [path.join(root, 'functions/api/zp-chat.js')],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'neutral',
      logLevel: 'silent',
    });
    const text = res.outputFiles[0].text;
    ok(`bundle functions/api/zp-chat.js (${text.length} bytes, all imports resolve)`);
    const keyLike = /gsk_[A-Za-z0-9]/.test(text);
    const bareGroq = /GROQ(?!_API_KEY)/.test(text);
    keyLike ? bad('bundle contains a gsk_ key-shaped value') : ok('bundle has no gsk_ key value');
    bareGroq ? bad('bundle contains the bare string GROQ') : ok('bundle has no bare GROQ (the name GROQ_API_KEY only)');
  } catch (e) {
    bad(`bundle failed: ${String(e && e.message).split('\n')[0]}`);
  }
}

// 3. notes not under site/
function* walk(dirPath) {
  for (const e of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const p = path.join(dirPath, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield p;
  }
}
const indexPath = path.join(root, 'zp-chat-data/notes-index.json');
if (fs.existsSync(indexPath)) {
  const idx = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  const long = idx.passages.map((p) => p.text).filter((t) => t.length >= 60);
  const siteRoot = path.join(root, 'site');
  let leaks = 0;
  let files = 0;
  // Text-like files only (notes are text; scanning every image or font would take minutes for no gain).
  const TEXT = /\.(html?|m?js|cjs|css|json|txt|md|xml|svg|webmanifest|map)$/i;
  if (fs.existsSync(siteRoot)) {
    for (const f of walk(siteRoot)) {
      if (!TEXT.test(f)) continue;
      files++;
      const body = fs.readFileSync(f, 'utf8');
      if (long.some((t) => body.includes(t))) { leaks++; console.log(`  leak in ${path.relative(root, f)}`); }
    }
  }
  leaks === 0 ? ok(`no notes passage (${long.length} checked) in ${files} file(s) under site/`) : bad(`${leaks} site file(s) contain notes text`);
} else {
  bad('zp-chat-data/notes-index.json missing, cannot check the site');
}

console.log(fails.length ? `FAIL zp-chat stage verify (${fails.length} failing)` : 'PASS zp-chat stage verify');
process.exit(fails.length ? 1 : 0);
