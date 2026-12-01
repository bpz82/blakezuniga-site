// t640u step 0 (Blake t664u "Go into detangling"): BEFORE snapshot for the module-system refactor (PLAN.md rev 3.1, Part C step 0).
// Writes checks/baselines/t640u-before-<sha>.json + PNG shots under checks/baselines/shots/. Touches no site file.
// Reads NO window.__* global (Decision 23 is unanswered): parts (a)/(e)/(g) are recorded as "pending Decision 23".
// Run: node checks/baselines/t640u-capture.mjs   (exit 1 if any part fails to capture)
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const SNAP_ZP = '/workspace/website/module-system-notes/snap-zp-ebea31b/zuniga-philosophy/zp-entrance.js';
const t0 = Date.now();
const sha = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
const OUT = path.join(HERE, `t640u-before-${sha}.json`);
const SHOTS = path.join(HERE, 'shots');
const out = { task: 't640u step 0 before snapshot', sha, capturedAt: new Date().toISOString(), notes: [], errors: [] };
const fail = (part, e) => { out.errors.push({ part, error: String(e && e.stack || e) }); console.error('FAIL', part, e); };

// ---------- playwright (installed playwright-core + the chromium build that is on disk) ----------
const require = createRequire(path.join(ROOT, 'package.json'));
let chromium;
for (const base of ['/workspace/website/node-checks/', ROOT + '/', '/workspace/website/']) {
  for (const m of ['playwright', 'playwright-core']) {
    try { chromium = require(require.resolve(m, { paths: [base] })).chromium; break; } catch (_) { }
  }
  if (chromium) break;
}
if (!chromium) { console.error('playwright not found'); process.exit(1); }
function chromePath() {   // the bundled build number may not match the installed browser; pick the newest chromium-* on disk
  const dir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
  const c = fs.existsSync(dir) ? fs.readdirSync(dir).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]) : [];
  for (const d of c) { const p = path.join(dir, d, 'chrome-linux64/chrome'); if (fs.existsSync(p)) return p; }
  return undefined;
}

// ---------- static server on a free port ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const fp = path.join(ROOT, p);
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(fp)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

// ---------- tiny PNG decoder (8-bit RGB/RGBA, non-interlaced: what Playwright writes) ----------
function decodePNG(buf) {
  let p = 8, w, h, ct, idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w * h * bpp), stride = w * bpp;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[row + x - bpp] : 0, b = y ? px[row - stride + x] : 0, c = x >= bpp && y ? px[row - stride + x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[row + x] = v & 255;
    }
  }
  return { w, h, bpp, px };
}
// Horizontal screen shift between two frames: column-luminance profiles of the middle band, best dx by mean abs diff.
function shiftX(pngA, pngB, maxDx = 250) {
  const prof = ({ w, h, bpp, px }) => {
    const c = new Float64Array(w);
    for (let y = Math.floor(h * 0.25); y < Math.floor(h * 0.75); y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * bpp; c[x] += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; }
    return c;
  };
  const A = decodePNG(pngA), B = decodePNG(pngB), a = prof(A), b = prof(B);
  let best = { dx: 0, err: Infinity }, err0 = 0;
  for (let dx = -maxDx; dx <= maxDx; dx++) {
    let s = 0, n = 0;
    for (let x = maxDx; x < A.w - maxDx; x++) { s += Math.abs(b[x + dx] - a[x]); n++; }
    s /= n; if (dx === 0) err0 = s;
    if (s < best.err - 1e-9) best = { dx, err: s };
  }
  if (err0 <= best.err + 1e-6) best = { dx: 0, err: err0 };   // ties (e.g. identical frames) mean "no shift"
  let diff = 0; for (let i = 0; i < A.px.length; i++) diff += Math.abs(A.px[i] - B.px[i]);
  // reliable = a clear minimum inside the search window (not at its edge, >= 10% better than no shift)
  const reliable = Math.abs(best.dx) < maxDx && best.err <= 0.9 * err0;
  return { dx: best.dx, sign: Math.sign(best.dx), reliable, maxDx, errAtBest: +best.err.toFixed(2), errAtZero: +err0.toFixed(2), meanPixelDiff: +(diff / A.px.length).toFixed(3) };
}

// ---------- browser helpers ----------
const SEED_RANDOM = `(() => { let s = 0x6d2b79f5; Math.random = () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();`;
const DEVICES = {
  desktop: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: 393, height: 852 }, screen: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
};
const KEEP = /\.(jpe?g|png|webp|gif|svg|json|m?js)(\?|$)/i;
const short = u => u.startsWith(ORIGIN) ? u.slice(ORIGIN.length) : u;
// DOM-only readiness (no window.__*): body[data-reveal="done"] (index.html:2048) + the amp13 model requested + network quiet.
// Headless SwiftShader renders at ~1-4 fps here, so the intro alone takes ~45 s.
async function settle(page, reqs, { quietMs = 6000, maxMs = 180000 } = {}) {
  const start = Date.now();
  let last = reqs.length, lastChange = Date.now();
  while (Date.now() - start < maxMs) {
    await page.waitForTimeout(1000);
    if (reqs.length !== last) { last = reqs.length; lastChange = Date.now(); }
    const done = await page.evaluate(() => document.body.dataset.reveal === 'done').catch(() => false);
    const amp = reqs.some(u => u.includes('/amp13/'));
    if (done && amp && Date.now() - lastChange > quietMs) return { settledMs: Date.now() - start, timedOut: false };
  }
  return { settledMs: Date.now() - start, timedOut: true };
}

const browser = await chromium.launch({ executablePath: chromePath(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  fs.mkdirSync(SHOTS, { recursive: true });

  // (i) average colour of the 9 desktop guitar textures (index.html `const files = {...}`, MOBILE=false branch)
  try {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const m = html.match(/^const files = (\{.*\});$/m);
    if (!m) throw new Error('`const files = {...}` not found in index.html');
    const files = new Function('MOBILE', 'return ' + m[1])(false);
    const page = await browser.newPage();
    await page.goto(ORIGIN + '/robots.txt');
    out.i_guitarAvgColour = { source: 'index.html:' + (html.slice(0, m.index).split('\n').length), method: 'browser canvas, natural size, mean of RGB over all pixels (alpha ignored)', keys: {} };
    for (const [k, f] of Object.entries(files)) {
      out.i_guitarAvgColour.keys[k] = await page.evaluate(async (src) => {
        const img = new Image(); img.src = src; await img.decode();
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data; let r = 0, gg = 0, b = 0; const n = d.length / 4;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
        const hx = v => Math.round(v / n).toString(16).padStart(2, '0');
        return { file: 'assets/' + src.split('/assets/')[1], size: c.width + 'x' + c.height, hex: '#' + hx(r) + hx(gg) + hx(b) };
      }, ORIGIN + '/assets/' + f);
    }
    await page.close();
  } catch (e) { fail('i', e); }

  // (d) request lists per device, (c) screen-shift signs + console errors, (h) pixel shots
  out.d_requests = {}; out.c_screenShift = { page: '/', method: 'column-luminance cross-correlation of the middle half rows; sign of best dx (+ = content moved right)' }; out.c_consoleErrors = {}; out.h_shots = {};
  for (const [dev, opts] of Object.entries(DEVICES)) {
    try {
      const ctx = await browser.newContext(opts);
      await ctx.addInitScript(SEED_RANDOM);
      const page = await ctx.newPage();
      const reqs = [], errs = [];
      page.on('request', r => { if (KEEP.test(r.url()) || ['image', 'script', 'fetch', 'xhr'].includes(r.resourceType())) reqs.push(short(r.url())); });
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
      page.on('pageerror', e => errs.push('pageerror: ' + String(e.message).slice(0, 300)));
      page.on('response', r => { if (r.status() >= 400) errs.push('http ' + r.status() + ' ' + short(r.url())); });
      await page.goto(ORIGIN + '/', { waitUntil: 'load', timeout: 60000 });
      const s = await settle(page, reqs);
      if (s.timedOut) fail('settle ' + dev, 'page did not settle in ' + s.settledMs + ' ms (reveal done + amp13 + network quiet)');
      const media = await page.evaluate(() => ({ coarse: matchMedia('(pointer: coarse)').matches, hover: matchMedia('(hover: hover)').matches, touchPoints: navigator.maxTouchPoints, screen: screen.width + 'x' + screen.height }));
      out.d_requests[dev] = { viewport: opts.viewport, media, settle: s, count: reqs.length, inOrder: reqs, amp13: reqs.filter(u => u.includes('/amp13/')), sortedUnique: [...new Set(reqs)].sort() };
      const shotFile = path.join(SHOTS, `t640u-before-${sha}-${dev}-${opts.viewport.width}x${opts.viewport.height}.png`);
      const { px } = decodePNG(await page.screenshot({ path: shotFile }));
      let lit = 0; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 30) lit++;
      const litFraction = +(lit / (px.length / 4)).toFixed(4);
      if (litFraction < 0.01) fail('h ' + dev, 'shot is black (lit fraction ' + litFraction + ')');
      out.h_shots[dev] = { file: path.relative(ROOT, shotFile), litFraction, note: 'after settle (data-reveal=done, amp13 requested, network quiet 6 s);Math.random seeded, clock NOT frozen, so pixels are a reference, not a bit-exact target' };
      if (dev === 'desktop') {
        // idle: no input since load (> 5 s), idle spin is eased in; two frames 8 s apart (slow headless frame rate)
        const a = await page.screenshot(); await page.waitForTimeout(8000); const b = await page.screenshot();
        out.c_screenShift.idle = { gapMs: 8000, ...shiftX(a, b) };
        // drag: mouse +120 px to the right in the centre of the canvas, frames before and 300 ms after release
        const W = opts.viewport.width, H = opts.viewport.height;
        const pre = await page.screenshot();
        await page.mouse.move(W / 2, H / 2); await page.mouse.down();
        for (let i = 1; i <= 12; i++) { await page.mouse.move(W / 2 + i * 10, H / 2); await page.waitForTimeout(16); }
        await page.mouse.up(); await page.waitForTimeout(2500);   // let the damped showYaw catch up at ~2 fps
        const post = await page.screenshot();
        out.c_screenShift.dragRight120px = { input: 'mouse, +120 px in 12 moves', ...shiftX(pre, post) };
      }
      await page.waitForTimeout(500);
      out.c_consoleErrors[dev] = errs;
      await ctx.close();
    } catch (e) { fail('d/c/h ' + dev, e); }
  }
  out.notes.push('(c) /zuniga-philosophy/ does not exist at this sha (ZP has not landed); only / was measured. Re-run on T0 adds it.');

  // (f) top-level model count per owner file (source scan: `new THREE.Mesh(` and `new THREE.*Geometry(`), excluding amp10/ and checks/
  try {
    const counts = {};
    const walk = d => { for (const n of fs.readdirSync(d, { withFileTypes: true })) {
      const rel = path.relative(ROOT, path.join(d, n.name));
      if (n.isDirectory()) { if (!/^(amp10|checks|node_modules|\.git)$/.test(rel)) walk(path.join(d, n.name)); continue; }
      if (!/\.(m?js|html)$/.test(n.name)) continue;
      const src = fs.readFileSync(path.join(d, n.name), 'utf8');
      const mesh = (src.match(/new THREE\.Mesh\(/g) || []).length, geo = (src.match(/new THREE\.\w*Geometry\(/g) || []).length;
      if (mesh || geo) counts[rel] = { mesh, geometry: geo };
    } };
    walk(ROOT);
    out.f_modelCounts = { method: 'source text count per file (new THREE.Mesh( / new THREE.*Geometry(); scene-children-by-owner count needs runtime scene access = pending Decision 23', perFile: counts };
  } catch (e) { fail('f', e); }

  // (b) notebook fixed-dt yaw series from the ZP snap's pure module (no DOM, no three.js)
  try {
    const zp = await import(pathToFileURL(SNAP_ZP).href);
    const dt = 1 / 60, series = [], st = { t: 0, yaw: 0 }, red = { t: 0, yaw: 0 };
    for (let f = 1; f <= 600; f++) { zp.spinStep(st, dt); zp.spinStep(red, dt, { reduced: true }); if (f % 30 === 0) series.push({ frame: f, tS: +(f * dt).toFixed(4), yaw: +st.yaw.toFixed(9) }); }
    out.b_notebookYaw = { source: SNAP_ZP.replace('/workspace/website/', ''), SPIN: zp.SPIN, dt: '1/60', frames: 600, everyNFrames: 30, series, reducedFinalYaw: red.yaw,
      dragYaw: { mouse_plus100px: zp.dragYaw(100, 'mouse'), touch_plus100px: zp.dragYaw(100, 'touch'), pen_plus100px: zp.dragYaw(100, 'pen') }, dampK_1_60: zp.dampK(dt) };
  } catch (e) { fail('b', e); }

  const pending = 'pending Decision 23 (needs window.__dbg / window.__* reads; not done)';
  out.a_guitarYawPitchFixedDt = pending;
  out.e_lightsAndPrograms = pending;
  out.g_introTimings = pending;
} finally {
  await browser.close();
  server.close();
}
out.runTimeS = +((Date.now() - t0) / 1000).toFixed(1);
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
console.log('wrote', path.relative(ROOT, OUT), 'in', out.runTimeS, 's;', out.errors.length, 'capture errors');
process.exit(out.errors.length ? 1 : 0);
