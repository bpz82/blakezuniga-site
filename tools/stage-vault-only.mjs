#!/usr/bin/env node
// stage-vault-only (t944u): build-output step for the production Cloudflare Pages project "vinyl-vault" (vault.blakezuniga.com).
// usage: node tools/stage-vault-only.mjs <src-dir> <out-dir>
//   <src-dir> = a clean `git archive` export of the branch (git archive HEAD | tar -x -C <src-dir>); <out-dir> must not exist or be empty.
// Output = the upload folder: a vault-only index.html (tools/vault-only-index.html, this step's template) + a WHITELIST copied byte-for-byte:
//   apps/ (whole), shared/, functions/ (the Pages Functions, unchanged), harness.css (the panel look), assets/fonts/ (title font).
// Nothing else is staged: no 3D scene (zuniga3d.js, vendor/three), no homepage tiles/amp/harness scripts, no repo index.html, no GitHub-Pages CNAME
// (it names the apex domain; Pages ignores it), no sitemap.xml / llms.txt / 404.html of the main site. robots.txt is written fresh.
// The source tree is only read; nothing is deleted anywhere (the out dir is created, never emptied).
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const [srcArg, outArg] = process.argv.slice(2);
if (!srcArg || !outArg) { console.error('usage: node tools/stage-vault-only.mjs <src-dir> <out-dir>'); process.exit(2); }
const src = path.resolve(srcArg), out = path.resolve(outArg);
if (src === out || out.startsWith(src + path.sep) || src.startsWith(out + path.sep)) { console.error('src and out must be separate folders'); process.exit(2); }
if (existsSync(out) && readdirSync(out).length) { console.error('out dir is not empty: ' + out); process.exit(2); }
for (const need of ['apps/vinyl-vault/vinyl-vault.js', 'apps/vinyl-vault/records.json', 'harness.css', 'functions/api/vault']) {
  if (!existsSync(path.join(src, need))) { console.error('src is missing ' + need); process.exit(2); }
}
mkdirSync(out, { recursive: true });
for (const rel of ['apps', 'shared', 'functions', 'harness.css', 'assets/fonts']) {
  cpSync(path.join(src, rel), path.join(out, rel), { recursive: true });
}
writeFileSync(path.join(out, 'index.html'), readFileSync(path.join(here, 'vault-only-index.html')));
writeFileSync(path.join(out, 'robots.txt'), 'User-agent: *\nAllow: /\n');
console.log('staged vault-only upload folder: ' + out);
