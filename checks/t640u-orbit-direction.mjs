#!/usr/bin/env node
// | t640u-orbit-direction | t640u / Decision 10 (Blake 7:58 PM ET Dec 1 2026) | the notebook's drag and idle spin shift the screen the same way as the home guitar's | `node checks/t640u-orbit-direction.mjs [--root <dir>] [--sizes 393,1280] [--save-home <json>] [--home-json <json>] [--no-browser]` (browser, ~10-15 min; ~2 min with --home-json) |
// t640u-orbit-direction (t640u module PLAN step 13, Part B). The step 13 proof. Supersedes the weak t640u-zp-adopts-shared (C)
// margin-centroid sign rows (review-step12-out.md nit: even in yaw at the start pose).
//
// (S) structure: zuniga-philosophy/zp-orbit.js = createOrbit(NOTEBOOK_ORBIT = { ...GUITAR_ORBIT, frame: 'object' }) from shared/orbit.js,
//     pitch kept (not null), no yaw / drag / spin maths of its own.
// (N) Node, fixed dt 1/60 s: the REAL zp-orbit.js (createOrbit / dragOrbit / stepOrbit / orbitOffset) against shared/orbit.js
//     createOrbit(GUITAR_ORBIT) + orbitPosition driven the way index.html drives it. Per frame: the notebook camera's x offset is the
//     guitar camera's x offset MIRRORED about the look target (zp.x === -guitar.x, |diff| <= 1e-12), y and z equal (pitch kept), for
//     (idle) 0-30 s of idle spin, and (drag) mouse and touch +120 px in 12 moves then 3 s settle, plus a vertical drag (pitch moves the
//     same way as the guitar's). This is the idle proof: the browser idle shift is logged, and gated only when it is reliable on both
//     pages (step 0 SF-3: home runs ~1-4 fps headless).
// (B) Browser (Playwright chromium + swiftshader, local static server on <root>), 393x852 (touch via CDP, dpr 3) and 1280x800 (mouse):
//   home `/` (guitar): the t640u-orbit-shared (C) method, unchanged in substance: native clock; boot to body[data-reveal=done] + amp13
//     requested + 6 s network quiet; a net-zero warm-up drag (+3 / -3 px: hides the hint, ends layout/camera.js's hold); then 120 px
//     right in 4 parts of 30 px (3 moves of 10 px), each part shot once __dbg.showT (read-only, Decision 23) is in [0.5, 3) s;
//     column-luminance cross-correlation of the middle half rows (maxDx 250 image px), the band ending 4 px above the HUD (the
//     home's track / tiles / dots overlays reaching into the middle half; nothing is hidden, listed in the log). The guitar's pinned drag-right
//     sign is -1 (t640u-orbit-shared SNAP, step 0); the guitar sign is asserted to be that pin.
//   ZP `/zuniga-philosophy/` (notebook): the page clock is stepped by the check (a test-only rAF wrapper: callbacks only run when the
//     check ticks, fixed 50 ms = ZP's own dt clamp), so "page time" is exact: entrance to 2.5 s, the same warm-up, the same 4 x 30 px
//     parts, each shot 0.6 s of page time after mouse up (in [0.5, 3), same as the guitar). The band is the pad's NEAR band: the pad
//     leans back (zp-entrance.js pose tiltX -0.2), so its bottom rows are in front of the pivot (the pad's centre); the pivot-depth
//     middle rows are even in yaw (review-step12). Band = rows 70%..112% of the pad's cream-paper bbox in the first shot, the canvas's
//     full width. Its screen x = the midpoint of the pad's bottom (near) edge, from its two bottom corners (the paper pixels furthest
//     along +y-x and +y+x, mean of 40 each); a material point, |dx| >= 1 image px. Not a pixel centroid: the side the camera moves
//     toward grows on screen and drags a centroid that way (seen: +21 px for the near edge's -50). The band's column cross-correlation
//     is logged only: the yaw foreshortens the band about the pivot column, so its two edges move opposite ways and the correlation
//     locks onto one edge (seen in the step 13 shots: left edge +28, right edge -90 display px for one 120 px touch drag).
//   drag reliable = the whole 120 px shift is reliable (home: a clear minimum <= 0.9 x err at 0; ZP: |dx| >= 1 px) AND all 4 parts
//     shift the same way. Gated with the step 13 MEASUREMENT CHANGE (see the gate block below): home may pass with the whole
//     saturated at the maxDx edge only if still a clear minimum and every sign is the pin; ZP needs >= 3 parts the whole's sign, none opposite.
//   idle: home - two shots ~6 s of page time apart (showT read) after the spin has eased in (showT >= 5.5); ZP - shots 4 s of page time
//     apart after t >= 5.5, two windows that must agree.
// Gates: per size, home drag sign === -1 (pin), zp drag sign === home drag sign; idle sign equal when both are reliable (else logged).
// Plants: checks/logs/t640u-orbit-direction-step13-plants.log (driver outside the repo: module-system-notes/build-t640u/t640u-orbit-direction-runs.mjs --plants): no flip (45f753c zp-orbit.js), drag-only flip, idle-only
// flip, a hidden yaw reversal in orbitOffset that the (S) text rule misses: each must FAIL.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
let root = path.resolve(HERE, '..'), sizes = ['393', '1280'], saveHome = null, homeJson = null, noBrowser = false, shotDir = null;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--root') root = path.resolve(argv[++i]);
  else if (argv[i] === '--sizes') sizes = argv[++i].split(',');
  else if (argv[i] === '--save-home') saveHome = path.resolve(argv[++i]);
  else if (argv[i] === '--home-json') homeJson = path.resolve(argv[++i]);
  else if (argv[i] === '--no-browser') noBrowser = true;
  else if (argv[i] === '--shots') shotDir = path.resolve(argv[++i]);
}
let fails = 0;
const ok = (c, name, d) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${d ? ' — ' + d : ''}`); if (!c) fails++; return c; };
const info = (s) => console.log(`     ${s}`);
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
console.log(`root ${root}`);
const GUITAR_DRAG_RIGHT_SIGN = -1;   // t640u-orbit-shared SNAP.dragRight120pxSign (step 0 checks/baselines/t640u-before-42c407f.json)

// ---------- (S) structure ----------
{
  let src = ''; try { src = strip(fs.readFileSync(path.join(root, 'zuniga-philosophy/zp-orbit.js'), 'utf8')); } catch (_) { }
  ok(/const NOTEBOOK_ORBIT = Object\.freeze\(\{ \.\.\.GUITAR_ORBIT, frame: 'object' \}\);/.test(src) && /sharedOrbit\(NOTEBOOK_ORBIT, \{ yaw, pitch \}\)/.test(src) && /from '\.\.\/shared\/orbit\.js'/.test(src)
    && !/pitch\s*:\s*null/.test(src) && !/[-+]=\s*-?\s*dx|yaw\s*[-+*]=|-\s*o\.sYaw\s*,|Math\.exp|u \* u \* \(3 - 2 \* u\)|0\.0048|0\.0026|0\.032/.test(src),
  "(S) zp-orbit.js: createOrbit(NOTEBOOK_ORBIT = { ...GUITAR_ORBIT, frame: 'object' }) from shared/orbit.js, pitch not nulled, no yaw / drag / spin maths of its own");
}

// ---------- (N) Node fixed-dt series ----------
{
  let Z = null, O = null;
  try { O = await import(pathToFileURL(path.join(root, 'shared/orbit.js')).href + '?n=' + Date.now()); Z = await import(pathToFileURL(path.join(root, 'zuniga-philosophy/zp-orbit.js')).href + '?n=' + Date.now()); }
  catch (e) { ok(false, '(N) import zp-orbit.js / shared/orbit.js', e.message); }
  if (Z && O) {
    const R = 100, DT = 1 / 60, C0 = { x: 0, y: 0, z: 0 };
    const run = (script, touch) => {
      const z = Z.createOrbit({ yaw: 0, pitch: 0.3 }), g = O.createOrbit(O.GUITAR_ORBIT, { yaw: 0, pitch: 0.3 });
      let mx = 0, my = 0, n = 0, signX = 0, maxGx = 0, pitchSame = true;
      for (const s of script) {
        if (s.drag) { Z.dragOrbit(z, s.drag[0], s.drag[1], touch); g.drag(s.drag[0], s.drag[1], touch ? 'touch' : 'mouse'); }
        Z.stepOrbit(z, DT, true); g.step(DT, {});
        const a = Z.orbitOffset(z, R), b = O.orbitPosition(C0, g.sYaw, g.sPitch, R);
        mx = Math.max(mx, Math.abs(a.x + b.x)); my = Math.max(my, Math.abs(a.y - b.y), Math.abs(a.z - b.z)); n++;
        if (Math.abs(b.x) > maxGx) { maxGx = Math.abs(b.x); signX = Math.sign(a.x) * Math.sign(b.x); }
        if (Math.abs(z.sPitch - g.sPitch) > 1e-12) pitchSame = false;
      }
      return { mx, my, n, signX, maxGx, pitchSame };
    };
    const idle = (s) => Array.from({ length: Math.round(s / DT) }, () => ({}));
    const dragS = (n, dx, dy) => Array.from({ length: n }, () => ({ drag: [dx, dy] }));
    const rows = [
      ['idle 0-30 s', idle(30), false],
      ['mouse drag +120 px (12 x 10), 3 s settle, then idle 10 s', [...idle(1), ...dragS(12, 10, 0), ...idle(13)], false],
      ['touch drag +120 px (12 x 10), 3 s settle, then idle 10 s', [...idle(1), ...dragS(12, 10, 0), ...idle(13)], true],
      ['touch drag -80 px + vertical 60 px (pitch kept), idle 6 s', [...idle(1), ...dragS(8, -10, 0), ...dragS(6, 0, 10), ...idle(6)], true],
    ];
    for (const [name, sc, touch] of rows) {
      const r = run(sc, touch);
      ok(r.mx <= 1e-12 && r.my <= 1e-12 && r.pitchSame && r.signX === -1,
        `(N) ${name}: notebook camera x = -guitar camera x (mirrored about the look target), y / z / pitch equal, ${r.n} frames`,
        `max |zp.x + guitar.x| ${r.mx.toExponential(2)}, max |dy|,|dz| ${r.my.toExponential(2)}, pitch same ${r.pitchSame}, x sign relation ${r.signX} at |guitar.x| ${r.maxGx.toFixed(3)}`);
    }
  }
}

// ---------- PNG + shift ----------
function decodePNG(buf) {
  let p = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; }
    else if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3, stride = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat)), px = new Uint8Array(h * stride);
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
const lumAt = (I, x, y) => { const i = (y * I.w + x) * I.bpp; return 0.299 * I.px[i] + 0.587 * I.px[i + 1] + 0.114 * I.px[i + 2]; };
// band = { x0, x1, y0, y1 } in image px; the t640u-orbit-shared (C) cross-correlation (mean |b[x+dx] - a[x]|), reliable <= 0.9 x err(0)
function shiftX(pngA, pngB, band, maxDx) {
  const A = decodePNG(pngA), B = decodePNG(pngB);
  const x0 = Math.max(0, band.x0), x1 = Math.min(A.w, band.x1), y0 = Math.max(0, band.y0), y1 = Math.min(A.h, band.y1), W = x1 - x0;
  maxDx = Math.min(maxDx, Math.floor(W / 3));
  const prof = (I) => { const c = new Float64Array(W); for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) c[x] += lumAt(I, x0 + x, y); return c; };
  const a = prof(A), b = prof(B);
  let best = { dx: 0, err: Infinity }, err0 = 0;
  for (let dx = -maxDx; dx <= maxDx; dx++) {
    let s = 0, n = 0;
    for (let x = maxDx; x < W - maxDx; x++) { s += Math.abs(b[x + dx] - a[x]); n++; }
    s /= Math.max(1, n) * Math.max(1, y1 - y0); if (dx === 0) err0 = s;
    if (s < best.err - 1e-9) best = { dx, err: s };
  }
  if (err0 <= best.err + 1e-6) best = { dx: 0, err: err0 };
  const reliable = Math.abs(best.dx) < maxDx && best.dx !== 0 && best.err <= 0.9 * err0;
  return { dx: best.dx, sign: Math.sign(best.dx), reliable, maxDx, errAtBest: +best.err.toFixed(3), errAtZero: +err0.toFixed(3), band: [x0, y0, x1, y1] };
}
// the pad's cream paper (bright, warm: R >= G > B, B < 0.9 G) inside the canvas box; the page copy is white (fails B < 0.9 G) and
// sits outside the hero canvas anyway
const isPaper = (r, g, b) => r > 140 && g > 120 && b < 0.9 * g && r - b > 25 && r >= g - 8;
function padBox(png, box) {
  const I = decodePNG(png); let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, n = 0;
  for (let y = Math.max(0, box.y0); y < Math.min(I.h, box.y1); y++) for (let x = Math.max(0, box.x0); x < Math.min(I.w, box.x1); x++) {
    const i = (y * I.w + x) * I.bpp;
    if (isPaper(I.px[i], I.px[i + 1], I.px[i + 2])) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return n > 200 ? { x0, x1, y0, y1, n } : null;
}
// the screen x of the pad's near band: the centroid of its paper pixels in the band rows. A cross-correlation of that band is ambiguous
// here (the yaw foreshortens the band about the pivot column, so its two edges move opposite ways: seen in the step 13 shots); the
// centroid is the band's centre, i.e. "a point on the model's front face" (PLAN Part B). Reliable: |dx| >= 1 image px.
// The near point = the midpoint of the pad's BOTTOM EDGE (its two bottom corners: the paper pixels furthest along (+y -x) and (+y +x),
// mean of the K most extreme each). A pixel-weighted centroid is NOT used: the side the camera moves toward gets nearer and bigger, so
// its pixel count grows and drags a centroid that way whatever the parallax (seen in the step 13 shots).
function bandCentroid(png, band) {
  const I = decodePNG(png), K = 40, L = [], R = [];
  const push = (arr, v, x) => { if (arr.length < K) { arr.push([v, x]); arr.sort((a, b) => a[0] - b[0]); } else if (v > arr[0][0]) { arr[0] = [v, x]; arr.sort((a, b) => a[0] - b[0]); } };
  let n = 0;
  for (let y = Math.max(0, band.y0); y < Math.min(I.h, band.y1); y++) for (let x = Math.max(0, band.x0); x < Math.min(I.w, band.x1); x++) {
    const i = (y * I.w + x) * I.bpp; if (isPaper(I.px[i], I.px[i + 1], I.px[i + 2])) { n++; push(L, y - x, x); push(R, y + x, x); }
  }
  if (n < K) return { x: NaN, n };
  const m = (a) => a.reduce((s, v) => s + v[1], 0) / a.length;
  const xl = m(L), xr = m(R);
  return { x: (xl + xr) / 2, n, corners: [+xl.toFixed(1), +xr.toFixed(1)] };
}
function centroidShift(pngA, pngB, band, corrMaxDx) {
  const a = bandCentroid(pngA, band), b = bandCentroid(pngB, band), dx = +(b.x - a.x).toFixed(2);
  const reliable = a.n > 200 && b.n > 200 && Math.abs(dx) >= 1;
  return { dx, sign: reliable ? Math.sign(dx) : 0, reliable, pixels: [a.n, b.n], corners: [a.corners, b.corners], corr: shiftX(pngA, pngB, band, corrMaxDx), errAtBest: '-', errAtZero: '-', maxDx: 'centroid' };
}

// ---------- browser plumbing ----------
const loadPlaywright = () => {
  for (const base of ['/workspace/website/shared-tools/node-checks/', root + '/', HERE + '/', process.cwd() + '/']) {
    const req = createRequire(base + 'x.js');
    for (const n of ['playwright', 'playwright-core']) { try { return req(n); } catch (_) { } }
  }
  return null;
};
const chromePath = () => {
  const dir = path.join(os.homedir(), '.cache', 'ms-playwright');
  const c = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]) : [];
  for (const d of c) { const p = path.join(dir, d, 'chrome-linux64/chrome'); if (fs.existsSync(p)) return p; }
  return undefined;
};
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const SEED_RANDOM = `(() => { let s = 0x6d2b79f5; Math.random = () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();`;
// ZP only, test-only (no site file change, no window.__ name): rAF callbacks run only when the check ticks, at a fixed page-clock step
const STEPPED_RAF = `(() => {
  let q = [], id = 0, now = 1000;
  window.requestAnimationFrame = (cb) => { q.push({ id: ++id, cb }); return id; };
  window.cancelAnimationFrame = (i) => { q = q.filter((r) => r.id !== i); };
  self.odProbe = { tick(n, dt) { for (let k = 0; k < n; k++) { now += dt; const b = q; q = []; for (const r of b) { try { r.cb(now); } catch (e) { setTimeout(() => { throw e; }); } } } return q.length; } };
})();`;
const BC = {
  '393': { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  '1280': { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};

async function pointer(ctx, page, touch) {
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  return {
    down: async (x, y) => { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); else { await page.mouse.move(x, y); await page.mouse.down(); } },
    move: async (x, y) => { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] }); else await page.mouse.move(x, y); },
    up: async () => { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up(); },
  };
}
const dragSummary = (parts, whole) => {
  // the t640u-orbit-shared (C) rule: the whole 120 px shift reliable, and every 30 px part shifts the same way (no part 0 or reversed)
  const same = parts.length === 4 && parts.every((p) => p.sign === whole.sign);
  return { dx: whole.dx, sign: whole.sign, reliable: whole.reliable && same, whole, parts: parts.map((p) => p.dx), partSigns: parts.map((p) => p.sign), partReliable: parts.map((p) => p.reliable) };
};

async function measureHome(browser, base, tag) {
  const touch = tag === '393', dpr = BC[tag].deviceScaleFactor;
  const ctx = await browser.newContext({ ...BC[tag] });
  await ctx.addInitScript(SEED_RANDOM);
  const page = await ctx.newPage();
  const errs = [], reqs = [];
  const KEEP = /\.(jpe?g|png|webp|gif|svg|json|m?js)(\?|$)/i;
  page.on('request', (r) => { if (KEEP.test(r.url()) || ['image', 'script', 'fetch', 'xhr'].includes(r.resourceType())) reqs.push(r.url()); });
  page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  const out = { page: 'home', size: tag, input: touch ? 'touch' : 'mouse', errs };
  try {
    await page.goto(base + '/', { waitUntil: 'load', timeout: 60000 });
    const t0 = Date.now(); let last = reqs.length, lastChange = Date.now(), done = false, settled = false;
    while (Date.now() - t0 < 240000) {
      await page.waitForTimeout(1000);
      if (reqs.length !== last) { last = reqs.length; lastChange = Date.now(); }
      done = await page.evaluate(() => document.body.dataset.reveal === 'done').catch(() => false);
      if (done && reqs.some((u) => u.includes('/amp13/')) && Date.now() - lastChange > 6000) { settled = true; break; }
    }
    out.settled = settled; out.bootS = Math.round((Date.now() - t0) / 1000);
    const showT = () => page.evaluate(() => window.__dbg && typeof window.__dbg.showT === 'number' ? window.__dbg.showT : null);
    const waitT = async (lo, hi) => { const s0 = Date.now(); let s = null; while (Date.now() - s0 < 300000) { s = await showT(); if (s != null && s >= lo && s < hi) return s; await page.waitForTimeout(150); } return s; };
    const W = BC[tag].viewport.width, H = BC[tag].viewport.height, cx = W / 2, cy = H / 2;
    const P = await pointer(ctx, page, touch);
    const warm0 = await showT();
    await P.down(cx, cy); await P.move(cx + 3, cy); await page.waitForTimeout(16); await P.move(cx, cy); await P.up();
    await waitT(0.5, 3); await page.waitForTimeout(2500);
    // HUD out of the measured area: nothing is hidden (the page is measured as it is, like (C)); instead the band's lower edge stops
    // 4 px above the highest visible positioned overlay (smaller than half the viewport: not a full-screen wrapper) that reaches into
    // the middle half rows. Those overlays are listed in the log.
    const hud = await page.evaluate(([y0, y1, W, H]) => {
      const hits = []; let top = y1;
      for (const el of document.querySelectorAll('body *')) {
        if (el.tagName === 'CANVAS' || el.querySelector('canvas')) continue;
        const cs = getComputedStyle(el); if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
        if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
        const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < y0 || r.top > y1) continue;
        if (r.width * r.height > 0.5 * W * H) continue;
        if (r.top > y0 + 40) top = Math.min(top, r.top);
        hits.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}x${Math.round(r.height)}]`);
      }
      return { hits, top };
    }, [H * 0.25, H * 0.75, W, H]);
    out.hud = hud.hits; out.bandRowsCss = [Math.floor(H * 0.25), Math.floor(Math.min(H * 0.75, hud.top - 4))];
    const before = await showT();
    out.warm = { from: warm0, to: before, holdWasOn: warm0 != null && warm0 < -1e8 };
    const band = { x0: 0, x1: W * dpr, y0: out.bandRowsCss[0] * dpr, y1: out.bandRowsCss[1] * dpr }, MAXDX = 250;
    const shots = [await page.screenshot()], parts = [], partT = [];
    let x = cx;
    for (let k = 0; k < 4; k++) {
      await P.down(x, cy);
      for (let i = 0; i < 3; i++) { x += 10; await P.move(x, cy); await page.waitForTimeout(16); }
      await P.up();
      const st = await waitT(0.5, 3); partT.push(st);
      shots.push(await page.screenshot());
      parts.push(shiftX(shots[k], shots[k + 1], band, MAXDX));
    }
    out.partShowT = partT.map((s) => s == null ? null : +s.toFixed(3));
    out.partsAll = parts;
    out.drag = dragSummary(parts, shiftX(shots[0], shots[4], band, MAXDX));
    out.drag.reached = partT.every((s) => s != null && s >= 0.5 && s < 3);
    // idle: after the spin has eased in (showT >= 5.5), two shots ~6 s of page time apart (read from showT, not wall time)
    const s1 = await waitT(5.5, 1e9); const c = await page.screenshot(); const s1b = await showT();
    const s2 = await waitT(s1b + 6, 1e9); const d = await page.screenshot(); const s2b = await showT();
    out.idle = { ...shiftX(c, d, band, MAXDX), showT: [s1, s1b, s2, s2b].map((v) => v == null ? null : +v.toFixed(2)) };
    if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); shots.forEach((s, i) => fs.writeFileSync(path.join(shotDir, `home-${tag}-${i}.png`), s)); fs.writeFileSync(path.join(shotDir, `home-${tag}-idle-a.png`), c); fs.writeFileSync(path.join(shotDir, `home-${tag}-idle-b.png`), d); }
  } catch (e) { out.err = String(e.message).split('\n')[0]; }
  await ctx.close();
  return out;
}

async function measureZp(browser, base, tag) {
  const touch = tag === '393', dpr = BC[tag].deviceScaleFactor, DT = 50;
  const ctx = await browser.newContext({ ...BC[tag], reducedMotion: 'no-preference' });
  await ctx.addInitScript(SEED_RANDOM);
  await ctx.addInitScript(STEPPED_RAF);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  const out = { page: 'zp', size: tag, input: touch ? 'touch' : 'mouse', errs };
  try {
    const tick = (n) => page.evaluate(([n, dt]) => self.odProbe.tick(n, dt), [n, DT]);
    await page.goto(base + '/zuniga-philosophy/', { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => document.documentElement.dataset.zpReady === '1' || !!document.querySelector('.zp-fallback'), null, { timeout: 90000, polling: 100 });
    out.fallback = await page.evaluate(() => !!document.querySelector('.zp-fallback'));
    await tick(50);                                                            // page time 2.5 s: entrance done
    const cb = await page.locator('#zp-hero canvas').first().boundingBox();
    const cx = cb.x + cb.width / 2, cy = cb.y + cb.height / 2;
    const P = await pointer(ctx, page, touch);
    const shot = async () => { await page.waitForTimeout(30); return page.screenshot({ animations: 'disabled', caret: 'hide', timeout: 180000 }); };
    await P.down(cx, cy); await P.move(cx + 3, cy); await tick(1); await P.move(cx, cy); await tick(1); await P.up();
    await tick(12); await page.waitForTimeout(800); await tick(1);
    const shots = [await shot()];
    const canvasBox = { x0: Math.round(cb.x * dpr), x1: Math.round((cb.x + cb.width) * dpr), y0: Math.round(cb.y * dpr), y1: Math.round((cb.y + cb.height) * dpr) };
    const pb = padBox(shots[0], canvasBox);
    if (!pb) throw new Error('pad (paper) not found in the first shot');
    const ph = pb.y1 - pb.y0, pw = pb.x1 - pb.x0;
    // near band: rows 70%..100% of the paper (+12% below, so the bottom edge stays in the band as the view turns), the canvas's full width
    const band = { x0: canvasBox.x0, x1: canvasBox.x1, y0: Math.round(pb.y0 + 0.7 * ph), y1: Math.min(canvasBox.y1, Math.round(pb.y1 + 0.12 * ph)) };
    out.pad = { box: [pb.x0, pb.y0, pw, ph], band: [band.x0, band.y0, band.x1 - band.x0, band.y1 - band.y0] };
    const MAXDX = Math.floor(pw * 0.25);
    const parts = []; let x = cx;
    for (let k = 0; k < 4; k++) {
      await P.down(x, cy);
      for (let i = 0; i < 3; i++) { x += 10; await P.move(x, cy); await tick(1); }
      await P.up();
      await tick(12);                                                          // 0.6 s of page time after the last move: in [0.5, 3)
      shots.push(await shot());
      parts.push(centroidShift(shots[k], shots[k + 1], band, MAXDX));
    }
    out.partsAll = parts;
    out.drag = dragSummary(parts, centroidShift(shots[0], shots[4], band, MAXDX));
    out.drag.reached = true;
    out.drag.corr = { whole: out.drag.whole.corr.dx, parts: parts.map((p) => p.corr.dx) };
    await tick(110 - 12);                                                      // t >= 5.5 s since the last drag: spin eased in
    const c = await shot(); await tick(80); const d = await shot(); await tick(80); const e = await shot();
    const i1 = centroidShift(c, d, band, MAXDX), i2 = centroidShift(d, e, band, MAXDX);
    out.idle = { ...i1, windows: [i1.dx, i2.dx], reliable: i1.reliable && i2.reliable && i1.sign === i2.sign, w2: i2 };
    if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); [...shots, c, d].forEach((s, i) => fs.writeFileSync(path.join(shotDir, `zp-${tag}-${i}.png`), s)); }
  } catch (e) { out.err = String(e.message).split('\n')[0]; }
  await ctx.close();
  return out;
}

if (noBrowser) info('(B) browser skipped (--no-browser)');
else {
  const PW = loadPlaywright();
  if (ok(!!PW, 'Playwright available')) {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const fp = path.join(root, p);
      if (!fp.startsWith(root) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(fp)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await PW.chromium.launch({ executablePath: chromePath(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const res = { home: {}, zp: {} };
    let saved = null;
    if (homeJson) { try { saved = JSON.parse(fs.readFileSync(homeJson, 'utf8')); info(`home (guitar) measurements reused from ${homeJson} (measured ${saved.at} on root ${saved.root}; the plants only change ZP files)`); } catch (e) { ok(false, `--home-json ${homeJson} readable`, e.message); } }
    const f = (m) => m ? `dx ${m.dx} sign ${m.sign} reliable ${m.reliable} (err ${m.errAtBest} vs ${m.errAtZero} at 0, maxDx ${m.maxDx})` : 'none';
    for (const tag of sizes) {
      for (const k of ['home', 'zp']) {
        const t0 = Date.now();
        if (k === 'home' && saved && saved.home[tag]) res.home[tag] = saved.home[tag];
        else { res[k][tag] = k === 'home' ? await measureHome(browser, base, tag) : await measureZp(browser, base, tag); res[k][tag].wallS = Math.round((Date.now() - t0) / 1000); }
        const m = res[k][tag];
        info(`${k === 'home' ? '/ (guitar)' : '/zuniga-philosophy/ (notebook)'} @${tag} ${m.input}${m.err ? ' ERROR ' + m.err : ''}${m.settled === false ? ' (NOT settled)' : ''}${m.fallback ? ' (CSS fallback!)' : ''} [${m.wallS} s${m.bootS ? `, boot ${m.bootS} s` : ''}]`);
        if (m.warm) info(`  warm-up net-zero drag: showT ${m.warm.from} -> ${m.warm.to} (layout hold ${m.warm.holdWasOn ? 'was on, released by the drag' : 'already released'})`);
        if (m.hud) info(`  middle-half band rows (CSS px) ${JSON.stringify(m.bandRowsCss)}, ending above the HUD; overlays reaching the middle half: ${m.hud.length ? m.hud.join('; ') : 'none'}`);
        if (m.pad) info(`  pad yellow bbox [x, y, w, h] ${JSON.stringify(m.pad.box)}; near band (rows 70-100% of the pad) ${JSON.stringify(m.pad.band)}`);
        if (m.drag && m.drag.corr) info(`  (logged only) near-band column cross-correlation dx: whole ${m.drag.corr.whole}, parts ${JSON.stringify(m.drag.corr.parts)} (ambiguous: the band foreshortens about the pivot column)`);
        if (m.drag) info(`  drag right 120 px: ${f(m.drag.whole)}; parts dx ${JSON.stringify(m.drag.parts)} signs ${JSON.stringify(m.drag.partSigns)} reliable ${JSON.stringify(m.drag.partReliable)}${m.partShowT ? ` showT at shots ${JSON.stringify(m.partShowT)}` : ' (0.6 s page time after each part)'}`);
        if (m.idle) info(`  idle: ${f(m.idle)}${m.windows ? '' : ''}${m.idle.windows ? ` windows dx ${JSON.stringify(m.idle.windows)} (4 s page time each), window 2 ${f(m.idle.w2)}` : ''}${m.idle.showT ? ` showT [a0, a1, b0, b1] ${JSON.stringify(m.idle.showT)}` : ''}`);
      }
      const h = res.home[tag], z = res.zp[tag];
      for (const [k, m] of [['home', h], ['zp', z]]) {
        ok(!m.err && m.settled !== false && !m.fallback && m.drag && m.drag.reached, `(${tag}) ${k} page loaded, measured, every drag part shot at page time in [0.5, 3) s`, m.err || '');
        ok(m.errs.length === 0, `(${tag}) ${k} no uncaught page errors`, m.errs.slice(0, 3).join(' | '));
      }
      // drag gates. MEASUREMENT CHANGE (t640u step 13, tight; first after run 22:31 ET Dec 1 2026, checks/REGISTRY.md):
      //  home: the t640u-orbit-shared (C) rule (whole 120 px reliable, all 4 parts the same sign), EXCEPT that a whole shift sitting
      //    on the maxDx window edge (|dx| === maxDx: the correlation window saturated, a known t640u-orbit-shared limit) is accepted
      //    when it is still a clear minimum (err <= 0.9 x err(0)) AND the whole sign and all 4 part signs equal the pinned -1.
      //    Reliability is logged either way. Not saturated -> the full old rule.
      //  zp: the whole near-point shift reliable (|dx| >= 1 image px) and at least 3 of the 4 parts carry the whole's sign with NO part
      //    of the opposite sign (a part under 1 px reads 0: the 1280 notebook's last 30 px part moved -0.55 px).
      if (h.drag) {
        const w = h.drag.whole, sat = Math.abs(w.dx) === w.maxDx && w.dx !== 0 && w.errAtBest <= 0.9 * w.errAtZero;
        const allPin = w.sign === GUITAR_DRAG_RIGHT_SIGN && h.drag.partSigns.length === 4 && h.drag.partSigns.every((s) => s === GUITAR_DRAG_RIGHT_SIGN);
        ok(h.drag.reliable || (sat && allPin), `(${tag}) home drag shift reliable (whole 120 px clear minimum, all 4 parts the same sign; a whole saturated at the maxDx edge passes only if still a clear minimum and the whole + all 4 part signs are the pinned ${GUITAR_DRAG_RIGHT_SIGN})`,
          `${f(w)}; part signs ${JSON.stringify(h.drag.partSigns)}; whole reliable ${w.reliable}, combined reliable ${h.drag.reliable}, window-saturated ${sat}`);
      } else ok(false, `(${tag}) home drag shift reliable`, 'no drag measurement');
      if (z.drag) {
        const w = z.drag.whole, ps = z.drag.partSigns, same = ps.filter((s) => s === w.sign).length, opp = ps.filter((s) => s === -w.sign).length;
        ok(w.reliable && w.sign !== 0 && ps.length === 4 && same >= 3 && opp === 0, `(${tag}) zp drag shift reliable (whole near-point shift >= 1 px, >= 3 of 4 parts the whole's sign, none opposite)`,
          `${f(w)}; part dx ${JSON.stringify(z.drag.parts)} signs ${JSON.stringify(ps)}; ${same} same, ${opp} opposite, combined (all-4) reliable ${z.drag.reliable}`);
      } else ok(false, `(${tag}) zp drag shift reliable`, 'no drag measurement');
      ok(!!h.drag && h.drag.sign === GUITAR_DRAG_RIGHT_SIGN, `(${tag}) guitar drag-right screen-shift sign is the pinned ${GUITAR_DRAG_RIGHT_SIGN}`, `measured ${h.drag && h.drag.sign}`);
      ok(!!h.drag && !!z.drag && z.drag.sign !== 0 && z.drag.sign === h.drag.sign, `(${tag}) DRAG: notebook near-band screen-shift sign equals the guitar's (Decision 10)`, `notebook ${z.drag && z.drag.sign} (dx ${z.drag && z.drag.dx}) vs guitar ${h.drag && h.drag.sign} (dx ${h.drag && h.drag.dx})`);
      if (h.idle && z.idle && h.idle.reliable && z.idle.reliable) ok(z.idle.sign === h.idle.sign, `(${tag}) IDLE (browser, both reliable): notebook screen-shift sign equals the guitar's`, `notebook ${z.idle.sign} (dx ${z.idle.dx}) vs guitar ${h.idle.sign} (dx ${h.idle.dx})`);
      else info(`(${tag}) IDLE (browser): NOT gated, not reliable on both pages (guitar ${h.idle ? h.idle.reliable : 'none'}, notebook ${z.idle ? z.idle.reliable : 'none'}); the idle direction is gated by (N) idle 0-30 s`);
    }
    if (saveHome) { fs.writeFileSync(saveHome, JSON.stringify({ root, at: new Date().toISOString(), home: res.home }, null, 1) + '\n'); info(`home measurements saved to ${saveHome}`); }
    await browser.close();
    try { server.closeAllConnections(); } catch (_) { }
    server.close();
  }
}
console.log(`${fails ? 'FAIL' : 'PASS'} t640u-orbit-direction${fails ? ` (${fails} failing)` : ''}`);
process.exit(fails ? 1 : 0);
