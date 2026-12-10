// t958u (Blake, Dec 9 2026): "a small circular icon above the tiles that shows its two pages... like two small dots."
// Behaviour check, real Chrome (SwiftShader). Loads the tree under test (default: this repo; --tree <dir> overrides, used for the
// fail-before run on an extracted f245b8b) and the BASE f245b8b (git archive) at 393x852 (mobile+touch) and 1280x800 in parallel;
// each page is loaded once (the slow 3D intro is paid once per page), waiting for body.dataset.reveal==='done'.
//  393: .zg-dots visible; exactly pages = 1 + ceil(maxScroll / visibleRowWidth) dots (2), all circular; dots above the tile row and
//       horizontally centred; active = page 0 at rest; after right-to-left drags to the end active = last page; tapping dot 0 scrolls
//       back to the start; a tap on a dot does not open a tile.
//  1280: no dots visible (the row fits).  Both: tile rects equal the f245b8b rects (size and position unchanged).
// Usage: node checks/t958u-page-dots.mjs [--tree <dir> | --tree-rev <git rev>] [--shots <dir>]   (PW=<playwright-core index.mjs> overrides the browser lib)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const t0 = Date.now();
let fails = 0; const report = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails++; };
const treeRev = arg('--tree-rev'), tree = treeRev ? fs.mkdtempSync(path.join(os.tmpdir(), 't958u-tree-')) : path.resolve(arg('--tree') || root);
if (treeRev) execSync(`git -C ${JSON.stringify(root)} archive ${treeRev} | tar -x -C ${JSON.stringify(tree)}`);
const base = fs.mkdtempSync(path.join(os.tmpdir(), 't958u-base-')); execSync(`git -C ${JSON.stringify(root)} archive f245b8b | tar -x -C ${JSON.stringify(base)}`);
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
const sA = await serve(tree), sB = await serve(base);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const VPS = [{ n: '393', w: 393, h: 852, phone: true }, { n: '1280', w: 1280, h: 800, phone: false }];
const rects = () => [...document.querySelectorAll('.zg-ring .zg-tile')].map((e) => { const r = e.getBoundingClientRect(); return { l: +r.left.toFixed(2), r: +r.right.toFixed(2), t: +r.top.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2) }; });
const dotInfo = () => {
  const c = document.querySelector('.zg-ring .zg-dots'); if (!c) return { present: false, dots: [] };
  const cs = getComputedStyle(c), ring = document.querySelector('.zg-ring');
  const dots = [...c.querySelectorAll('.zg-dot')].map((d) => { const r = d.getBoundingClientRect(), s = getComputedStyle(d); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, radius: s.borderTopLeftRadius, disp: cs.display, on: d.classList.contains('zg-dot-on'), cur: d.getAttribute('aria-current') === 'true' }; });
  return { present: true, display: cs.display, visibility: getComputedStyle(ring).visibility, opacity: +getComputedStyle(ring).opacity, dots };
};
async function run(url, vp, isTree) {
  const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, isMobile: vp.phone, hasTouch: vp.phone });
  const p = await ctx.newPage(); await p.goto(url, { waitUntil: 'commit', timeout: 120000 });
  await p.waitForFunction(() => document.body && document.body.dataset.reveal === 'done' && document.querySelector('.zg-ring.zg-on'), null, { timeout: 280000, polling: 500 });
  await p.waitForTimeout(1200);
  // t965u: under a loaded box the reveal/scale transition can still be running at the fixed wait; measure only once the tile rects hold still for two reads 600 ms apart (same assertions, only the moment of measuring is steadier; never loosens a value)
  { let prev = null, still = false; for (let i = 0; i < 100 && !still; i++) { const cur = JSON.stringify(await p.evaluate(rects)); if (cur === prev) still = true; else { prev = cur; await p.waitForTimeout(600); } } if (!still) throw new Error('tile rects never held still in 60 s (layout never settled): not measuring'); }
  const o = { rects: await p.evaluate(rects) };
  if (isTree) {
    o.rest = await p.evaluate(dotInfo);
    if (shots) await p.screenshot({ path: path.join(shots, `dots-${vp.n}-page1.png`) });
    if (vp.phone) {
      const y = o.rects[0].t + o.rects[0].h / 2;
      const drag = async (x0, x1) => { await p.mouse.move(x0, y); await p.mouse.down(); for (let i = 1; i <= 12; i++) await p.mouse.move(x0 + (x1 - x0) * i / 12, y); await p.mouse.up(); await p.waitForTimeout(250); };
      for (let k = 0; k < 4; k++) await drag(vp.w * 0.9, vp.w * 0.1);
      o.end = await p.evaluate(dotInfo); o.endRects = await p.evaluate(rects);
      if (shots) await p.screenshot({ path: path.join(shots, `dots-${vp.n}-page2.png`) });
      const d0 = o.end.dots[0];
      if (d0) { await p.touchscreen.tap((d0.l + d0.r) / 2, (d0.t + d0.b) / 2); await p.waitForTimeout(300); }
      o.back = await p.evaluate(dotInfo); o.backRects = await p.evaluate(rects);
      o.panel = await p.evaluate(() => { const r = document.getElementById('zg-root'); return !!document.querySelector('.zg-panel') || (!!r && r.dataset.state === 'paused'); });
    }
  }
  await ctx.close(); return o;
}
const jobs = [];
for (const vp of VPS) { jobs.push(run(`http://localhost:${sB.address().port}/`, vp, false)); jobs.push(run(`http://localhost:${sA.address().port}/`, vp, true)); }
const res = await Promise.all(jobs);
for (let i = 0; i < VPS.length; i++) {
  const vp = VPS[i], B = res[2 * i], T = res[2 * i + 1], tag = vp.n, d = T.rest.dots;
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
  report(T.endRects[0].l < T.rects[0].l - 5, `${tag}: right-to-left drag scrolled the row (tile 0 left ${T.rects[0].l} -> ${T.endRects[0].l})`);
  report(e.length === pages && e[pages - 1].on && e.slice(0, -1).every((x) => !x.on), `${tag}: after dragging to the end the active dot is the last page`);
  const bk = T.back.dots;
  report(Math.abs(T.backRects[0].l - T.rects[0].l) < 1 && bk[0] && bk[0].on, `${tag}: tapping dot 0 scrolls back to the start (tile 0 left ${T.backRects[0].l}) and dot 0 is active`);
  report(!T.panel, `${tag}: a dot tap does not open a tile`);
}
await b.close(); sA.close(); sB.close();
console.log(`runtime ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(fails ? `FAIL (${fails})` : 'ALL PASS'); process.exit(fails ? 1 : 0);
