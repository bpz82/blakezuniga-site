// t944u-vv-vault-only (Blake: production Vinyl Vault project serves JUST the Vault at /). Node 22+, no browser, no deps, ~1 s. Exit 0 = PASS, 1 = FAIL.
// Runs tools/stage-vault-only.mjs on a clean `git archive` export of HEAD into a temp dir and asserts the staged upload folder:
//   index.html mounts the Vault (imports apps/vinyl-vault/vinyl-vault.js, calls mountVinylVault) inside the harness panel structure (.zg-panel--full > .zg-head + .zg-body, shadow root);
//   has no 3D / home / amp boot (no modulepreload, no zuniga3d.js, no vendor/three, no harness.js / widgets.js / amp / layout scripts);
//   has its own title, a self-canonical on the vault host, no close X; apps/, shared/, functions/, harness.css are byte-identical to the repo (single-sourced);
//   the staged page is not the repo index.html and the repo index.html / SEO files are untouched vs 051eb4c (baseline moved from be505a4 at t981u: Blake approved the VV guard + reserved-username fix, Dec 10 2026); no CNAME / sitemap staged; the 3D scene files are not staged.
// Evidence: checks/logs/t944u-before.log (be505a4, no stage step: exit 1), checks/logs/t944u-after.log (exit 0).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const tmp = mkdtempSync(path.join(tmpdir(), 't944u-'));
const src = path.join(tmp, 'src'), out = path.join(tmp, 'out');
mkdirSync(src);
execFileSync('bash', ['-c', `git -C "${ROOT}" archive HEAD | tar -x -C "${src}"`]);
const stage = path.join(src, 'tools/stage-vault-only.mjs');
t('stage script exists in the repo', existsSync(stage), 'tools/stage-vault-only.mjs');
const r = existsSync(stage) ? spawnSync('node', [stage, src, out], { encoding: 'utf8' }) : { status: 1, stderr: 'missing' };
t('stage script runs (exit 0)', r.status === 0, String(r.stderr || '').trim().slice(0, 200));
const read = (p, rel) => { try { return readFileSync(path.join(p, rel), 'utf8'); } catch (_) { return ''; } };
const html = read(out, 'index.html');
t('staged index.html exists', html.length > 200);
t('imports apps/vinyl-vault/vinyl-vault.js and calls mountVinylVault', /import\s*\{\s*mountVinylVault\s*\}\s*from\s*'\.\/apps\/vinyl-vault\/vinyl-vault\.js'/.test(html) && /mountVinylVault\(content/.test(html));
t('records.json resolved relative to the page', /apps\/vinyl-vault\/records\.json/.test(html));
t('harness panel structure: .zg-panel--full > .zg-head + .zg-body (shadow root)', /zg-panel zg-panel--full[\s\S]*class="zg-head"[\s\S]*class="zg-body"/.test(html) && /attachShadow\(/.test(html));
t('header shows VINYL VAULT title via .zg-title', /class="zg-title"[^>]*>Vinyl Vault</.test(html));
t('uses harness.css (not a copied style)', /<link rel="stylesheet" href="harness\.css">/.test(html));
t('no close X in the header', !/zg-close|aria-label="Close"/.test(html));
t('no modulepreload / three / zuniga3d', !/modulepreload/.test(html) && !/three/i.test(html) && !/zuniga3d/.test(html));
t('no home / amp / tiles scripts', !/(harness|widgets|chrome|layout-runtime|amp-chrome|walk-help|photos|widget-ids)\.js/.test(html) && !/<canvas|id="hud"|id="joy"|amp1[03]|photo-tv/.test(html));
t('own title, not the homepage title', /<title>Vinyl Vault — Blake Z<\/title>/.test(html) && !/Blues Folk Guitarist/.test(html));
t('self-canonical on the vault host, indexable, no homepage JSON-LD', /rel="canonical" href="https:\/\/vault\.blakezuniga\.com\/"/.test(html) && !/noindex/.test(html) && !/application\/ld\+json/.test(html));
const walk = (d, base = d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name))]);
const same = (dir) => {
  const files = existsSync(path.join(src, dir)) ? walk(path.join(src, dir)) : [];
  const bad = files.filter((f) => !existsSync(path.join(out, dir, f)) || !readFileSync(path.join(out, dir, f)).equals(readFileSync(path.join(src, dir, f))));
  const extra = existsSync(path.join(out, dir)) ? walk(path.join(out, dir)).filter((f) => !files.includes(f)) : [];
  return { n: files.length, bad, extra };
};
for (const d of ['apps/vinyl-vault', 'shared', 'functions']) {
  const s = same(d);
  t(`${d}/* in the staged folder is byte-identical to the repo (${s.n} files, none missing, none extra)`, s.n > 0 && !s.bad.length && !s.extra.length, [...s.bad, ...s.extra].slice(0, 4).join(','));
}
t('functions/api/vault/* Pages Functions staged', ['me', 'record', 'rate', 'comment', 'verify', 'code', 'username', 'logout', 'moderate'].every((n) => existsSync(path.join(out, 'functions/api/vault', n + '.js'))));
t('harness.css staged byte-identical', existsSync(path.join(out, 'harness.css')) && readFileSync(path.join(out, 'harness.css')).equals(readFileSync(path.join(src, 'harness.css'))));
t('title font staged', existsSync(path.join(out, 'assets/fonts/ZunigaMission-Regular-v3.woff2')));
t('staged records.json + covers exist', existsSync(path.join(out, 'apps/vinyl-vault/records.json')) && existsSync(path.join(out, 'apps/vinyl-vault/covers')));
t('3D scene / vendor / home files are NOT staged', !['zuniga3d.js', 'vendor', 'photo-tv', 'photos', 'amp10', 'amp13', 'harness.js', 'widgets.js', 'layout.json', 'chrome.js'].some((p) => existsSync(path.join(out, p))));
t('no CNAME, sitemap.xml, llms.txt, 404.html, wrangler.jsonc, migrations staged', !['CNAME', 'sitemap.xml', 'llms.txt', '404.html', 'wrangler.jsonc', 'migrations'].some((p) => existsSync(path.join(out, p))));
t('robots.txt allows crawling and names no apex sitemap', /Allow: \//.test(read(out, 'robots.txt')) && !/blakezuniga\.com\/sitemap/.test(read(out, 'robots.txt')));
t('staged index.html differs from the repo index.html', html !== read(ROOT, 'index.html'));
const base = spawnSync('git', ['-C', ROOT, 'diff', '--quiet', '051eb4c', 'HEAD', '--', 'index.html', 'harness.css', 'harness.js', 'widgets.js', 'apps', 'shared', 'functions', 'CNAME', 'sitemap.xml', 'robots.txt', 'llms.txt']);
t('repo index.html / apps / shared / functions / SEO files unchanged vs 051eb4c', base.status === 0);
const again = spawnSync('node', [stage, src, out], { encoding: 'utf8' });
t('refuses a non-empty out dir (never overwrites)', existsSync(stage) && again.status !== 0);
console.log(fails ? `FAIL: ${fails} failing` : 'PASS: all');
process.exit(fails ? 1 : 0);
