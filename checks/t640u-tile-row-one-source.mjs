#!/usr/bin/env node
// | t640u-tile-row-one-source | t640u / Decision 14 (Blake 7:58 PM ET Dec 1 2026) | the amp's avoided area (index.html amp11WidgetRow) is the real apps row: rowLayout() from apps-row.js across, the real row's rest bottom down; no row maths of its own | `node checks/t640u-tile-row-one-source.mjs [--root <dir>] [--rev <sha>] [--plant <name>] [--plants] [--sizes 393,1280]` (browser, ~1 min; --plants ~6 min) |
// t640u-tile-row-one-source (t640u module PLAN step 14). index.html amp11WidgetRow used to MIRROR an old harness.js layout (shrink-to-fit
// tiles, `H > W ? 110 : 88` bottom pad); harness.js has since moved to apps-row.js rowLayout() (tiles never shrink) and pad 136 on a
// portrait phone, so on phones the amp avoided a row that is not where the real one is.
// (S) static, on the served index.html: exactly one import of rowLayout from './apps-row.js' and no other apps-row.js specifier;
//     amp11WidgetRow calls rowLayout(; no row maths of its own (no 0.168 / 0.225 tile size, no `110 : 88` / `136` pad, no
//     shrink-to-fit Math.max(72, fit), no function rowLayout / tileSize); no site file other than apps-row.js defines rowLayout.
// (D) browser (Playwright chromium + swiftshader, local static server on <root>, files served from disk unless overlaid in memory),
//     393x852 (touch, dpr 3) and 1280x800, `/?amp9Place=0` (the amp7 place v4 search is the one path that reads amp11WidgetRow;
//     the default v9 search does not use the row). After window.__ampPlace.row exists (the placement's own read-out of the row it
//     avoided), the check measures the real row itself: tile count n, the first .zg-tile's applied scale (rect width / offsetWidth),
//     the .zg-ring left padding (safe area) and its intro rise (ring rect top), and the tile's REST bottom = rect bottom - rise.
//     Reference: rowLayout({ vw, count: n, sc, sl }) imported in Node from the SERVED apps-row.js (the same bytes the page runs).
//     Expected: x0 = leftPad, x1 = min(vw, leftPad + n vwid + (n - 1) GAP), y1 = the real rest bottom, y0 = y1 - vwid.
//     Gate per size: |x0|, |x1|, |y0|, |y1|, |width (y1 - y0) - vwid| <= 0.5 px.
// --rev <sha>: serve index.html from `git show <sha>:index.html` (fail-before). A file without the row read-out gets it in memory
//     (two test-only lines: keep amp11WidgetRow's return value; add row: {...} to the v4 __ampPlace). Logged.
// --plant <name>: one in-memory mutation of the working index.html / apps-row.js (nothing on disk is written):
//     old-formula   amp11WidgetRow replaced by the 3af17f1 one (old size / shrink / pad formula), import kept      -> must FAIL
//     inline-drift  the import removed, an inline copy of apps-row.js rowLayout with tile size 0.225 -> 0.2       -> must FAIL
//     call-drift    import kept, rowLayout called without sc (a drift the (S) text rules do not see)              -> must FAIL
//     shared-drift  apps-row.js itself drifted (0.225 -> 0.2): harness.js and the amp move together (one source)    -> must PASS
// --plants: runs the unplanted control (must PASS) and each plant above as a child process; exits nonzero if any disagrees.
// Fail-before: checks/logs/t640u-tile-row-one-source-step14-before.log (--rev 3af17f1); pass-after: ...-step14-after.log;
// plants: ...-step14-plants.log. Exits nonzero on fail.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
let root = path.resolve(HERE, '..'), rev = null, plant = null, plants = false, sizes = ['393', '1280'];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--root') root = path.resolve(argv[++i]);
  else if (argv[i] === '--rev') rev = argv[++i];
  else if (argv[i] === '--plant') plant = argv[++i];
  else if (argv[i] === '--plants') plants = true;
  else if (argv[i] === '--sizes') sizes = argv[++i].split(',');
}
let fails = 0;
const ok = (c, name, d) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${d ? ' — ' + d : ''}`); if (!c) fails++; return c; };
const info = (s) => console.log(`     ${s}`);
const OLD_REV = '3af17f1';
const PLANTS = { 'old-formula': 'FAIL', 'inline-drift': 'FAIL', 'call-drift': 'FAIL', 'shared-drift': 'PASS' };

// ---------- --plants driver ----------
if (plants) {
  console.log(`t640u-tile-row-one-source plants on ${root} (each in memory; nothing on disk is written)`);
  for (const p of [null, ...Object.keys(PLANTS)]) {
    const want = p ? PLANTS[p] : 'PASS';
    const args = [fileURLToPath(import.meta.url), '--root', root, '--sizes', sizes.join(','), ...(p ? ['--plant', p] : [])];
    const t0 = Date.now(), r = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 900000 });
    const got = r.status === 0 ? 'PASS' : r.status === 1 ? 'FAIL' : `ENV(${r.status}${r.signal ? ' ' + r.signal : ''})`;
    console.log(`\n=== ${p || 'control (no plant)'}: ${got} (want ${want}, ${Math.round((Date.now() - t0) / 1000)} s) ===`);
    for (const l of (r.stdout + r.stderr).split('\n')) if (/^(FAIL|ok  )|^     (plant|served|\d+x\d+)/.test(l)) console.log('  ' + l);
    ok(got === want, `plant ${p || 'control'} -> ${want}`, got);
  }
  console.log(fails ? `FAIL t640u-tile-row-one-source plants (${fails} failing)` : 'PASS t640u-tile-row-one-source plants');
  process.exit(fails ? 1 : 0);
}

// ---------- served files (disk + in-memory overlay) ----------
const disk = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const overlay = new Map();
const once = (s, a, b, what) => { const k = s.split(a).length - 1; if (k !== 1) { ok(false, `${what}: target text found exactly once`, `found ${k}`); return s; } return s.replace(a, () => b); };
const fnText = (s) => { const m = s.match(/function amp11WidgetRow\(W, H\) \{[\s\S]*?\n\}/); return m ? m[0] : null; };
let html = disk('index.html'), appsRow = disk('apps-row.js');
if (rev) {
  html = execFileSync('git', ['-C', root, 'show', `${rev}:index.html`], { encoding: 'utf8' });
  info(`served index.html = git show ${rev}:index.html`);
  if (!/\brow: \{ x0: row\.x0/.test(html)) {
    html = once(html, '  const ring = amp11WidgetRow(W, H).circles;', '  const row = amp11WidgetRow(W, H), ring = row.circles;', 'rev read-out 1');
    html = once(html, 'searchMs: Math.round(searchMs), moves };',
      "searchMs: Math.round(searchMs), moves, row: { x0: row.x0, y0: row.y0, x1: row.x1, y1: row.y1, size: row.size, n: document.querySelectorAll('.zg-tile').length, circles: ring.length } };", 'rev read-out 2');
    info('served index.html has no row read-out: added in memory (test-only: keep amp11WidgetRow()\'s result, add row: {...} to the v4 __ampPlace)');
  }
}
if (plant) {
  if (!(plant in PLANTS)) { ok(false, `known plant ${plant}`); process.exit(1); }
  info(`plant ${plant} (in memory)`);
  if (plant === 'old-formula') {
    const old = fnText(execFileSync('git', ['-C', root, 'show', `${OLD_REV}:index.html`], { encoding: 'utf8' })), cur = fnText(html);
    if (ok(!!old && !!cur, 'plant old-formula: both amp11WidgetRow texts found')) html = once(html, cur, old, 'plant old-formula');
  } else if (plant === 'inline-drift') {
    html = once(html, "import { GAP, rowLayout } from './apps-row.js';", '', 'plant inline-drift (import)');
    const copy = appsRow.replace(/^export /gm, '').replace('Math.round(vw * 0.225)', 'Math.round(vw * 0.2)');
    const cur = fnText(html);
    if (cur) html = once(html, cur, copy + '\n' + cur, 'plant inline-drift (copy)');
  } else if (plant === 'call-drift') {
    html = once(html, 'rowLayout({ vw: W, count: Math.max(1, n), sc, sl })', 'rowLayout({ vw: W, count: Math.max(1, n), sl })', 'plant call-drift');
  } else if (plant === 'shared-drift') {
    appsRow = once(appsRow, 'Math.round(vw * 0.225)', 'Math.round(vw * 0.2)', 'plant shared-drift');
  }
}
overlay.set('/index.html', html);
overlay.set('/apps-row.js', appsRow);
info(`served root ${root}${rev ? ` (index.html from ${rev})` : ''}${plant ? ` + plant ${plant}` : ''}`);

// ---------- (S) static ----------
{
  const specs = html.match(/['"]\.\/apps-row\.js['"]/g) || [];
  const imp = html.match(/import\s*\{[^}]*\browLayout\b[^}]*\}\s*from\s*'\.\/apps-row\.js'/g) || [];
  ok(imp.length === 1 && specs.length === 1, "S. index.html imports rowLayout from './apps-row.js' exactly once, no other apps-row.js specifier", `imports ${imp.length}, specifiers ${specs.length}`);
  const fn = fnText(html) || '';
  ok(/\browLayout\(/.test(fn), 'S. amp11WidgetRow calls rowLayout(');
  const maths = [[/\b[WHvw]+ \* 0\.168\b/, 'desktop tile size 0.168'], [/\* 0\.225\b/, 'phone tile size 0.225'], [/\? 110 : 88\b/, 'pad 110 : 88'],
    [/\? 136 : 110\b/, 'pad 136 : 110'], [/Math\.max\(72, fit\)/, 'shrink-to-fit'], [/function rowLayout\b/, 'own rowLayout'], [/function tileSize\b/, 'own tileSize']];
  const hit = maths.filter(([re]) => re.test(html)).map(([, n]) => n);
  ok(hit.length === 0, 'S. no row maths of its own in index.html', hit.join(', '));
  const defs = [];
  const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'checks' || e.name === 'retired') continue;
    const p = d ? d + '/' + e.name : e.name;
    if (e.isDirectory()) walk(p);
    else if (/\.(m?js|html)$/.test(e.name)) { const s = overlay.has('/' + p) ? overlay.get('/' + p) : fs.readFileSync(path.join(root, p), 'utf8'); if (/function rowLayout\b/.test(s)) defs.push(p); }
  } };
  walk('');
  ok(defs.length === 1 && defs[0] === 'apps-row.js', 'S. rowLayout defined only in apps-row.js (no second copy)', defs.join(', '));
}

// ---------- (D) browser ----------
const loadPlaywright = () => {
  for (const base of ['/workspace/website/shared-tools/node-checks/', root + '/', HERE + '/', process.cwd() + '/']) {
    const req = createRequire(base + 'x.js');
    for (const n of ['playwright', 'playwright-core']) { try { return req(n); } catch (_) { } }
  }
  return null;
};
const chromePath = () => {
  const dir = path.join(os.homedir(), '.cache', 'ms-playwright');
  let c = []; try { c = fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]); } catch (_) { }
  for (const d of c) { const p = path.join(dir, d, 'chrome-linux64/chrome'); if (fs.existsSync(p)) return p; }
  return undefined;
};
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };
// t640u predicates MEASUREMENT CHANGE (tight; Blake via the parent 2:05 AM ET Dec 2; WEBSITE, Claude review pending): apps-row.js now
// imports { widthOnlyPhone } from './shared/device.js'. A data: URL cannot resolve a relative specifier, so EXACTLY that one specifier
// (at most once) is pointed at the served root's shared/device.js file URL (the same bytes the server sends; device.js is never
// overlaid). Every other byte of the served apps-row.js is imported as before; any other relative import still throws here.
const DEV_SPEC = "from './shared/device.js'";
const devN = appsRow.split(DEV_SPEC).length - 1;
if (devN > 1) { ok(false, `served apps-row.js has ${devN} './shared/device.js' specifiers (expected at most 1)`); process.exit(1); }
const appsRowNode = appsRow.replace(DEV_SPEC, `from '${pathToFileURL(path.join(root, 'shared/device.js')).href}'`);
const M = await import('data:text/javascript;base64,' + Buffer.from(appsRowNode).toString('base64'));
const PW = loadPlaywright();
if (ok(!!PW && typeof M.rowLayout === 'function', 'Playwright available; served apps-row.js exports rowLayout')) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const type = MIME[path.extname(p)] || 'application/octet-stream';
    if (overlay.has(p)) { res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); return res.end(overlay.get(p)); }
    const fp = path.join(root, p);
    if (!fp.startsWith(root) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await PW.chromium.launch({ executablePath: chromePath(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const VIEW = { '393': [393, 852, true], '1280': [1280, 800, false] };
  const f1 = (v) => (Number.isFinite(v) ? v.toFixed(2) : String(v));
  for (const tag of sizes) {
    const [w, h, phone] = VIEW[tag];
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 3 : 1, hasTouch: phone, isMobile: phone });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    const t0 = Date.now();
    let m = null;
    try {
      await page.goto(base + '/?amp9Place=0');
      await page.waitForFunction(() => window.__ampPlace && window.__ampPlace.row && document.querySelector('.zg-tile'), null, { timeout: 300000 });
      m = await page.evaluate(() => {
        const tiles = document.querySelectorAll('.zg-tile'), t = tiles[0], ring = document.querySelector('.zg-ring');
        const b = t.getBoundingClientRect(), rise = ring ? ring.getBoundingClientRect().top : 0;
        return { row: window.__ampPlace.row, version: window.__ampPlace.version, n: tiles.length, sc: b.width / t.offsetWidth,
          sl: ring ? parseFloat(getComputedStyle(ring).paddingLeft) || 0 : 0, rise, restBottom: b.bottom - rise, tileLeft: b.left,
          vw: innerWidth, vh: innerHeight, homeTiles: window.__homeLayout && window.__homeLayout.tiles };
      });
    } catch (e) { info(`${w}x${h} ERROR ${e.message.split('\n')[0]}${errs.length ? ' | page errors: ' + errs.slice(0, 2).join(' | ') : ''}`); }
    const s = Math.round((Date.now() - t0) / 1000);
    if (ok(!!m, `D. ${w}x${h} placement read-out and real row measured`, `${s} s`)) {
      const lay = M.rowLayout({ vw: m.vw, count: Math.max(1, m.n), sc: m.sc, sl: m.sl });
      const ex = { x0: lay.leftPad, x1: Math.min(m.vw, lay.leftPad + m.n * lay.vwid + (m.n - 1) * M.GAP), y1: m.restBottom };
      ex.y0 = ex.y1 - lay.vwid;
      const r = m.row, width = r.y1 - r.y0;
      info(`${w}x${h} ${m.version}; real row: n ${m.n}, applied scale ${m.sc.toFixed(4)}, safe-left ${m.sl}, intro rise ${f1(m.rise)}, rest bottom ${f1(m.restBottom)}, first tile left ${f1(m.tileLeft)}, layout.json tiles ${JSON.stringify(m.homeTiles || {})}`);
      info(`${w}x${h} rowLayout(): size ${lay.size}, vwid ${f1(lay.vwid)}, pitch ${f1(lay.pitch)}, leftPad ${f1(lay.leftPad)}, overflow ${lay.overflow}`);
      info(`${w}x${h} amp avoided  x ${f1(r.x0)}..${f1(r.x1)}  y ${f1(r.y0)}..${f1(r.y1)}  tile ${f1(width)}  (circles ${r.circles})`);
      info(`${w}x${h} expected     x ${f1(ex.x0)}..${f1(ex.x1)}  y ${f1(ex.y0)}..${f1(ex.y1)}  tile ${f1(lay.vwid)}`);
      const d = { x0: r.x0 - ex.x0, x1: r.x1 - ex.x1, y0: r.y0 - ex.y0, y1: r.y1 - ex.y1, tile: width - lay.vwid };
      const worst = Math.max(...Object.values(d).map(Math.abs));
      ok(worst <= 0.5, `D. ${w}x${h} amp avoided area = rowLayout() across + the real row's rest bottom (<= 0.5 px)`,
        Object.entries(d).map(([k, v]) => `${k} ${v >= 0 ? '+' : ''}${f1(v)}`).join(', '));
    }
    await ctx.close();
  }
  await browser.close();
  server.close();
}
console.log(fails ? `FAIL t640u-tile-row-one-source (${fails} failing)` : 'PASS t640u-tile-row-one-source');
process.exit(fails ? 1 : 0);
