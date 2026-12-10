// t948u (Blake, Dec 9 2026): "we built the apps to slide right to left so we can keep the buttons big."
// Behaviour check, real Chrome (SwiftShader). Serves the tree under test AND the BASE 9c3ebd3 (3-tile home, extracted with
// `git archive 9c3ebd3 | tar -x -C <tmp>`), loads both at 393x852 (mobile+touch) and 1280x800, waits for body.dataset.reveal==='done'.
//  (a) every tile's rendered size (getBoundingClientRect) equals the same tile's size on base (tile by tile for the tiles base has;
//      extra tiles are compared with tile 0); the row top equals base;
//  (b) when the tiles overflow, a drag right-to-left moves the row (tile 0 left decreases) -- the existing amp11 drag-scroll;
//  (c) after scrolling to the end the last (ZP) tile is fully inside the viewport and elementFromPoint at its centre hits it.
// Usage: node checks/t948u-home-slide.mjs [--base <dir>] [--shots <dir>]   (PW=<playwright-core index.mjs> overrides the browser lib)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
let fails = 0; const report = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails++; };
let base = arg('--base');
if (!base) { base = fs.mkdtempSync(path.join(os.tmpdir(), 't948u-base-')); execSync(`git -C ${JSON.stringify(root)} archive 9c3ebd3 | tar -x -C ${JSON.stringify(base)}`); }
const shots = arg('--shots'); if (shots) fs.mkdirSync(shots, { recursive: true });
const { chromium } = await import(process.env.PW || '/workspace/website/node-checks/node_modules/playwright-core/index.mjs');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.jsonld': 'application/ld+json' };
const serve = (dir) => new Promise((res) => {
  const s = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(dir, u);
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(fs.readFileSync(f));
  });
  s.listen(0, () => res(s));
});
const sA = await serve(root), sB = await serve(base);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const VPS = [{ n: '393', w: 393, h: 852, phone: true }, { n: '1280', w: 1280, h: 800, phone: false }];
const rects = () => [...document.querySelectorAll('.zg-ring .zg-tile')].map((e) => { const r = e.getBoundingClientRect(); return { l: +r.left.toFixed(2), r: +r.right.toFixed(2), t: +r.top.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2) }; });
async function run(url, vp, isBranch) {
  const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, isMobile: vp.phone, hasTouch: vp.phone });
  const p = await ctx.newPage(); await p.goto(url, { waitUntil: 'commit', timeout: 120000 });
  await p.waitForFunction(() => document.body && document.body.dataset.reveal === 'done' && document.querySelector('.zg-ring.zg-on'), null, { timeout: 280000, polling: 1000 });
  await p.waitForTimeout(1500);
  // t965u: under a loaded box the reveal/scale transition can still be running at the fixed wait; measure only once the tile rects hold still for two reads 600 ms apart (same assertions, only the moment of measuring is steadier; never loosens a value)
  { let prev = null, still = false; for (let i = 0; i < 100 && !still; i++) { const cur = JSON.stringify(await p.evaluate(rects)); if (cur === prev) still = true; else { prev = cur; await p.waitForTimeout(600); } } if (!still) throw new Error('tile rects never held still in 60 s (layout never settled): not measuring'); }
  const o = { rects: await p.evaluate(rects) };
  if (isBranch) {
    const y = o.rects[0].t + o.rects[0].h / 2;
    const drag = async (x0, x1) => { await p.mouse.move(x0, y); await p.mouse.down(); for (let i = 1; i <= 12; i++) await p.mouse.move(x0 + (x1 - x0) * i / 12, y); await p.mouse.up(); await p.waitForTimeout(300); };
    if (shots) await p.screenshot({ path: path.join(shots, `branch-home-${vp.n}.png`) });
    for (let k = 0; k < 6; k++) await drag(vp.w * 0.9, vp.w * 0.1);   // right-to-left, repeated until the end
    o.after = await p.evaluate(rects);
    o.hit = await p.evaluate(() => { const ts = [...document.querySelectorAll('.zg-ring .zg-tile')], t = ts[ts.length - 1], r = t.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === t || t.contains(e)); });
    o.id = await p.evaluate(() => { const ts = document.querySelectorAll('.zg-ring .zg-tile'); const t = ts[ts.length - 1]; return (t.getAttribute('aria-label') || t.textContent || '').trim().slice(0, 40); });
    if (shots) await p.screenshot({ path: path.join(shots, `branch-home-${vp.n}-swiped.png`) });
  } else if (shots) await p.screenshot({ path: path.join(shots, `base-home-${vp.n}.png`) });
  await ctx.close(); return o;
}
const jobs = [];
for (const vp of VPS) { jobs.push(run(`http://localhost:${sB.address().port}/`, vp, false)); jobs.push(run(`http://localhost:${sA.address().port}/`, vp, true)); }
const res = await Promise.all(jobs);
for (let i = 0; i < VPS.length; i++) {
  const vp = VPS[i], B = res[2 * i], T = res[2 * i + 1], tag = vp.n;
  console.log(`info ${tag}: base tiles ${B.rects.length} widths ${JSON.stringify(B.rects.map((r) => r.w))}; tree tiles ${T.rects.length} widths ${JSON.stringify(T.rects.map((r) => r.w))}`);
  const eq = T.rects.length >= B.rects.length && T.rects.every((r, k) => Math.abs(r.w - (B.rects[k] || B.rects[0]).w) < 0.6 && Math.abs(r.h - (B.rects[k] || B.rects[0]).h) < 0.6);
  report(eq, `a ${tag}: every tile's rendered size equals the base 9c3ebd3 tile size`);
  report(Math.abs(T.rects[0].t - B.rects[0].t) < 1.5, `a ${tag}: row top equals base (${T.rects[0].t} vs ${B.rects[0].t})`);
  const overflow = T.rects[T.rects.length - 1].r > vp.w;
  report(T.rects.length > B.rects.length, `${tag}: tree has more tiles than base (${T.rects.length} vs ${B.rects.length})`);
  console.log(`info ${tag}: overflows the viewport at rest: ${overflow}`);
  if (overflow) report(T.after[0].l < T.rects[0].l - 5, `b ${tag}: a right-to-left drag scrolls the row (tile 0 left ${T.rects[0].l} -> ${T.after[0].l})`);
  else report(true, `b ${tag}: no overflow at this width (all tiles fit; nothing to scroll)`);
  const last = T.after[T.after.length - 1];
  report(last.l >= 0 && last.r <= vp.w + 0.5 && last.t >= 0 && last.t + last.h <= vp.h, `c ${tag}: last tile (${T.id}) fully inside the viewport at the end (l ${last.l}, r ${last.r} of ${vp.w})`);
  report(T.hit, `c ${tag}: last tile is the hit target at its centre (tappable)`);
}
await b.close(); sA.close(); sB.close();
console.log(fails ? `FAIL (${fails})` : 'ALL PASS'); process.exit(fails ? 1 : 0);
