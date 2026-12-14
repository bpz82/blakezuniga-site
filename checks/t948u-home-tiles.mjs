// t948u-home-tiles (merged Dec 14 2026 from t948u-home-slide + t958u-page-dots; Blake-approved suite plan /workspace/website/suite-algorithm-12.14.md).
// t948u (Blake, Dec 9 2026): "we built the apps to slide right to left so we can keep the buttons big."
// t958u (Blake, Dec 9 2026): "a small circular icon above the tiles that shows its two pages... like two small dots."
// Behaviour check, real Chrome (SwiftShader). Each screen size (393x852 mobile+touch, 1280x800) loads the tree under test ONCE and each baseline ONCE
// (BASE_A 9c3ebd3 = the 3-tile home, BASE_B f245b8b = the home before the dots), all six pages in one browser, waiting for body.dataset.reveal==='done'
// and for the tile rects to hold still (a ready signal, no fixed pause). Everything t948u AND t958u asserted, on the same loads:
//  t948u (a) every tile's rendered size equals the same tile on 9c3ebd3 (tiles it has; extra tiles compared with tile 0); row top equals 9c3ebd3; tree has more tiles than base
//        (b) when the tiles overflow, a right-to-left drag moves the row (tile 0 left decreases); (c) at the end the last (ZP) tile is fully inside the viewport and is the elementFromPoint hit at its centre
//  t958u 393: .zg-dots visible; exactly 2 dots, circular, above the tile row and horizontally centred; active = page 0 at rest; after dragging to the end the active dot = last page;
//        tapping dot 0 scrolls back to the start; a dot tap does not open a tile.  1280: no dots visible.  Both: tile rects (size + position + count) equal f245b8b.
// Usage: node checks/t948u-home-tiles.mjs [--base <dir>] [--base-b <dir>] [--tree <dir> | --tree-rev <git rev>] [--shots <dir>]   (PW=<playwright-core index.mjs> overrides the browser lib)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const t0 = Date.now();
let fails = 0; const report = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails++; };
const exportRev = (rev, tag) => { const d = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), tag)); execSync(`git -C ${JSON.stringify(root)} archive ${rev} | tar -x -C ${JSON.stringify(d)}`); return d; };
const treeRev = arg('--tree-rev'), tree = treeRev ? exportRev(treeRev, 't948u-tree-') : path.resolve(arg('--tree') || root);
const baseA = arg('--base') || exportRev('9c3ebd3', 't948u-base-'), baseB = arg('--base-b') || exportRev('f245b8b', 't958u-base-');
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
const sT = await serve(tree), sA = await serve(baseA), sB = await serve(baseB);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const VPS = [{ n: '393', w: 393, h: 852, phone: true }, { n: '1280', w: 1280, h: 800, phone: false }];
const rects = () => [...document.querySelectorAll('.zg-ring .zg-tile')].map((e) => { const r = e.getBoundingClientRect(); return { l: +r.left.toFixed(2), r: +r.right.toFixed(2), t: +r.top.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2) }; });
const dotInfo = () => {
  const c = document.querySelector('.zg-ring .zg-dots'); if (!c) return { present: false, dots: [] };
  const cs = getComputedStyle(c), ring = document.querySelector('.zg-ring');
  const dots = [...c.querySelectorAll('.zg-dot')].map((d) => { const r = d.getBoundingClientRect(), s = getComputedStyle(d); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, radius: s.borderTopLeftRadius, disp: cs.display, on: d.classList.contains('zg-dot-on'), cur: d.getAttribute('aria-current') === 'true' }; });
  return { present: true, display: cs.display, visibility: getComputedStyle(ring).visibility, opacity: +getComputedStyle(ring).opacity, dots };
};
// ready signal (replaces the fixed 1.2-1.5 s waits and 250-300 ms pauses): resolves once the tile rects have not changed for 500 ms and 3 frames (a busy box may draw only a frame every few seconds: 10 frames starved the wait under load) (the reveal / scale transition and any drag inertia are over); never loosens a value, only picks the moment of measuring
const settle = (p) => p.evaluate(() => new Promise((res, rej) => {
  const snap = () => JSON.stringify([...document.querySelectorAll('.zg-ring .zg-tile')].map((e) => { const r = e.getBoundingClientRect(); return [r.left.toFixed(2), r.top.toFixed(2), r.width.toFixed(2), r.height.toFixed(2)]; }));
  let prev = snap(), since = performance.now(), frames = 0; const start = since;
  const tick = () => { const cur = snap(), now = performance.now(); if (cur !== prev) { prev = cur; since = now; frames = 0; } else frames++;
    if (frames >= 3 && now - since >= 500) return res(true); if (now - start > 180000) return rej(new Error('tile rects never held still in 180 s (layout never settled): not measuring')); requestAnimationFrame(tick); };
  requestAnimationFrame(tick); }));
async function run(url, vp, isTree) {
  const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, isMobile: vp.phone, hasTouch: vp.phone });
  const p = await ctx.newPage(); await p.goto(url, { waitUntil: 'commit', timeout: 120000 });
  await p.waitForFunction(() => document.body && document.body.dataset.reveal === 'done' && document.querySelector('.zg-ring.zg-on'), null, { timeout: 280000, polling: 500 });
  await settle(p);
  const o = { rects: await p.evaluate(rects) };
  if (isTree) {
    o.rest = await p.evaluate(dotInfo);
    if (shots) await p.screenshot({ path: path.join(shots, `home-${vp.n}-rest.png`) });
    const y = o.rects[0].t + o.rects[0].h / 2;
    const drag = async (x0, x1) => { await p.mouse.move(x0, y); await p.mouse.down(); for (let i = 1; i <= 12; i++) await p.mouse.move(x0 + (x1 - x0) * i / 12, y); await p.mouse.up(); await settle(p); };
    for (let k = 0; k < 6; k++) await drag(vp.w * 0.9, vp.w * 0.1);   // right-to-left, repeated until the end (t948u 6 drags; t958u 4 reached the same end)
    o.after = await p.evaluate(rects); o.end = await p.evaluate(dotInfo);
    o.hit = await p.evaluate(() => { const ts = [...document.querySelectorAll('.zg-ring .zg-tile')], t = ts[ts.length - 1], r = t.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === t || t.contains(e)); });
    o.id = await p.evaluate(() => { const ts = document.querySelectorAll('.zg-ring .zg-tile'); const t = ts[ts.length - 1]; return (t.getAttribute('aria-label') || t.textContent || '').trim().slice(0, 40); });
    if (shots) await p.screenshot({ path: path.join(shots, `home-${vp.n}-end.png`) });
    if (vp.phone) {
      const d0 = o.end.dots[0];
      if (d0) { await p.touchscreen.tap((d0.l + d0.r) / 2, (d0.t + d0.b) / 2); await settle(p); }
      o.back = await p.evaluate(dotInfo); o.backRects = await p.evaluate(rects);
      o.panel = await p.evaluate(() => { const r = document.getElementById('zg-root'); return !!document.querySelector('.zg-panel') || (!!r && r.dataset.state === 'paused'); });
    }
  }
  await ctx.close(); return o;
}
const jobs = [];
for (const vp of VPS) { jobs.push(run(`http://localhost:${sA.address().port}/`, vp, false)); jobs.push(run(`http://localhost:${sB.address().port}/`, vp, false)); jobs.push(run(`http://localhost:${sT.address().port}/`, vp, true)); }
const res = await Promise.all(jobs);
for (let i = 0; i < VPS.length; i++) {
  const vp = VPS[i], A = res[3 * i], B = res[3 * i + 1], T = res[3 * i + 2], tag = vp.n, d = T.rest.dots;
  console.log(`info ${tag}: base 9c3ebd3 tiles ${A.rects.length} widths ${JSON.stringify(A.rects.map((r) => r.w))}; base f245b8b tiles ${B.rects.length}; tree tiles ${T.rects.length} widths ${JSON.stringify(T.rects.map((r) => r.w))}`);
  // ---- t948u: tiles keep their big base size, the row slides ----
  const eq = T.rects.length >= A.rects.length && T.rects.every((r, k) => Math.abs(r.w - (A.rects[k] || A.rects[0]).w) < 0.6 && Math.abs(r.h - (A.rects[k] || A.rects[0]).h) < 0.6);
  report(eq, `a ${tag}: every tile's rendered size equals the base 9c3ebd3 tile size`);
  report(Math.abs(T.rects[0].t - A.rects[0].t) < 1.5, `a ${tag}: row top equals base (${T.rects[0].t} vs ${A.rects[0].t})`);
  const overflow = T.rects[T.rects.length - 1].r > vp.w;
  report(T.rects.length > A.rects.length, `${tag}: tree has more tiles than base (${T.rects.length} vs ${A.rects.length})`);
  console.log(`info ${tag}: overflows the viewport at rest: ${overflow}`);
  if (overflow) report(T.after[0].l < T.rects[0].l - 5, `b ${tag}: a right-to-left drag scrolls the row (tile 0 left ${T.rects[0].l} -> ${T.after[0].l})`);
  else report(true, `b ${tag}: no overflow at this width (all tiles fit; nothing to scroll)`);
  const last = T.after[T.after.length - 1];
  report(last.l >= 0 && last.r <= vp.w + 0.5 && last.t >= 0 && last.t + last.h <= vp.h, `c ${tag}: last tile (${T.id}) fully inside the viewport at the end (l ${last.l}, r ${last.r} of ${vp.w})`);
  report(T.hit, `c ${tag}: last tile is the hit target at its centre (tappable)`);
  // ---- t958u: page dots ----
  const same = T.rects.length === B.rects.length && T.rects.every((r, k) => ['l', 't', 'w', 'h'].every((q) => Math.abs(r[q] - B.rects[k][q]) < 0.6));
  report(same, `${tag}: tile rects (size + position) equal f245b8b (${T.rects.length} tiles)`);
  console.log(`info ${tag}: dots container present ${T.rest.present}; dots ${d.length}`);
  if (!vp.phone) { report(d.length === 0 || d.every((x) => x.disp === 'none'), `${tag}: no dots visible (row fits; dots ${d.length})`); continue; }
  const pages = 2;   // 4 tiles of ~102 px + gaps on 393 px: maxScroll < one visible row width, so 1 + ceil(maxScroll / W) = 2
  report(T.rest.present && T.rest.display !== 'none' && T.rest.visibility === 'visible' && T.rest.opacity > 0.9, `${tag}: dots container present and visible`);
  report(d.length === pages, `${tag}: exactly the computed page count of dots (${d.length} vs ${pages})`);
  report(d.length > 0 && d.every((x) => x.w > 0 && Math.abs(x.w - x.h) < 0.1 && parseFloat(x.radius) >= x.w / 2 - 0.1), `${tag}: every dot is circular (${d.map((x) => x.w + 'x' + x.h + ' r' + x.radius).join(', ')})`);
  const top = Math.min(...T.rects.map((r) => r.t));
  report(d.length > 0 && d.every((x) => x.b <= top + 0.5 && x.b > top - 40), `${tag}: dots sit just above the tile row (dot bottom ${d[0] && d[0].b.toFixed(1)}, tiles top ${top})`);
  const cx = d.length ? (Math.min(...d.map((x) => x.l)) + Math.max(...d.map((x) => x.r))) / 2 : -1;
  report(Math.abs(cx - vp.w / 2) < 1.5, `${tag}: dots horizontally centred (centre ${cx.toFixed(1)} vs ${vp.w / 2})`);
  report(d.length > 1 && d[0].on && d[0].cur && !d[1].on, `${tag}: active dot is page 0 at rest`);
  const e = T.end.dots;
  report(T.after[0].l < T.rects[0].l - 5, `${tag}: right-to-left drag scrolled the row (tile 0 left ${T.rects[0].l} -> ${T.after[0].l})`);
  report(e.length === pages && e[pages - 1].on && e.slice(0, -1).every((x) => !x.on), `${tag}: after dragging to the end the active dot is the last page`);
  const bk = T.back.dots;
  report(Math.abs(T.backRects[0].l - T.rects[0].l) < 1 && bk[0] && bk[0].on, `${tag}: tapping dot 0 scrolls back to the start (tile 0 left ${T.backRects[0].l}) and dot 0 is active`);
  report(!T.panel, `${tag}: a dot tap does not open a tile`);
}
await b.close(); sT.close(); sA.close(); sB.close();
console.log(`runtime ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(fails ? `FAIL (${fails})` : 'ALL PASS'); process.exit(fails ? 1 : 0);
