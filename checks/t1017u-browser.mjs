// Shared plumbing for the t1017u browser checks (NOT a check, not registered): a static server for a tree, the headless Chromium launch (software GL, the same flags the earlier
// checks use), the "page is booted" waits, and the BASE tree export for before/after comparisons. Every temp folder goes under $TMPDIR (set it to a folder outside the tree under test; the whole-tree scan checks would see scratch inside it).
// A browser that cannot start or a boot that never finishes is ENV (exit 3), not FAIL: rerun alone once (checker bylaw 4).
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const TREE = path.resolve(process.env.CHECK_ROOT || path.join(here, '..'));   // the tree under test
export const HOME = path.resolve(here, '..');                                          // the tree this check file lives in (scratch + git live here)
export const BASE_REV = '7e0d10f';                                                     // the tree this speed round started from (before every t1017 change)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.jsonld': 'application/ld+json' };

export const scratch = (name) => { const d = path.join(process.env.TMPDIR || os.tmpdir(), name + '-' + process.pid); fs.mkdirSync(d, { recursive: true }); return d; };   // TMPDIR, like t948u (a scratch inside the scanned tree would trip the whole-tree scan checks)
export function exportRev(rev, name) {   // git archive <rev> into a fresh folder under .scratch/tmp
  const d = scratch(name); execSync(`git -C ${JSON.stringify(HOME)} archive ${rev} | tar -x -C ${JSON.stringify(d)}`, { stdio: 'pipe' }); return d;
}
// delay: { '<path suffix>': ms } holds that file's response back (slow network model); log: array that receives { t, url } per request
export function serve(dir, { delay = {}, log = null } = {}) {
  return new Promise((res) => {
    const s = http.createServer((q, r) => {
      let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(dir, u);
      if (log) log.push({ t: Date.now(), url: u });
      const send = () => { if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(fs.readFileSync(f)); };
      const d = Object.entries(delay).find(([k]) => u.endsWith(k)); if (d) setTimeout(send, d[1]); else send();
    });
    s.listen(0, '127.0.0.1', () => res({ url: 'http://127.0.0.1:' + s.address().port + '/', close: () => s.close() }));
  });
}
export async function playwright() {
  const lib = process.env.PW || '/workspace/website/node-checks/node_modules/playwright-core/index.mjs';
  return await import(lib);
}
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' };
export const DESKTOP = { viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 };
export async function launch() {
  const { chromium } = await playwright();
  // tools/suite.mjs starts ONE browser per browser slot and hands its endpoint down: connect to it instead of launching another (every check still opens its own context; close() only disconnects)
  if (process.env.ZG_BROWSER_WS) { try { return await chromium.connect(process.env.ZG_BROWSER_WS); } catch (e) { console.log('info shared browser not reachable (' + String(e.message).split('\n')[0] + '): launching a private one'); } }
  return chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
}
export const env = (msg) => { console.log('ENV ' + msg); process.exit(3); };
// seed: pin Math.random (the page draws its brushed-metal hardware texture with unseeded Math.random, so two loads differ by a few levels at the hardware: the pixel checks seed it)
export const SEED_RANDOM = () => { let a = 0x2f6e2b1; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export async function bootedPage(browser, ctxOpts, url, { until = 'ready', timeout = 280000, seed = false } = {}) {
  const ctx = await browser.newContext(ctxOpts); if (seed) await ctx.addInitScript(SEED_RANDOM); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  const cond = until === 'done' ? () => document.body.classList.contains('zg-reveal-done') && window.__amp8 && window.__amp8.fadedT
    : () => window.__zgBoot && window.__zgBoot.ready && document.body.classList.contains('zg-ready');
  try { await page.waitForFunction(cond, null, { timeout }); } catch (e) { env('the page did not finish booting within ' + timeout + ' ms (' + until + ')'); }
  return { ctx, page, errs };
}

// ---- the frame stepper (idle-30fps, word-fit-throttle): the page's own loop driven at an exact display rate, independent of how slow the software GPU is ----
// addStepper(ctx) must run BEFORE the page loads (init script): it wraps requestAnimationFrame, forwarding to the real one until startStepping turns it on.
export async function addStepper(ctx) {
  await ctx.addInitScript(() => {
    const real = window.requestAnimationFrame.bind(window); const F = window.__fakeRaf = { on: false, q: [], t: 0 };
    window.requestAnimationFrame = (cb) => { if (F.on) { F.q.push(cb); return F.q.length; } return real(cb); };
    F.step = (n, ms) => { const log = []; for (let i = 0; i < n; i++) { F.t += ms; const q = F.q; F.q = []; const r0 = window.__c ? window.__c.ren : 0; for (const cb of q) { try { cb(F.t); } catch (e) { console.error('step: ' + e.message); } } log.push(window.__c ? window.__c.ren - r0 : 0); } return log; };
  });
}
// after the boot: replace the scene's composer.render by a counter (window.__c.ren) and switch the stepper on. Returns step(n, ms = 16.667) -> per-step render counts.
export async function startStepping(page) {
  await page.evaluate(() => { const S = window.__dbg.STAGE; window.__c = { ren: 0 }; S.composer.render = () => { window.__c.ren++; }; const F = window.__fakeRaf; F.t = performance.now(); F.on = true; });
  // callbacks already waiting in the real rAF fire once on a real frame and then re-register into the stepper: wait for that (a step loop inside one evaluate never lets a real frame run)
  await page.waitForFunction(() => window.__fakeRaf.q.length > 0, null, { timeout: 60000, polling: 100 });   // polling: playwright's default polling is a rAF, which is the stepper now await page.waitForTimeout(1500);
  const step = (n, ms = 1000 / 60) => page.evaluate(([n, ms]) => window.__fakeRaf.step(n, ms), [n, ms]); step.page = page; return step;
}

// READY SIGNAL (replaces the fixed 1.2-3 s pauses after a camera move / park): resolves once the page's camera (position + orientation) has not changed for `frames` real animation frames
// AND `ms` of real time (the page's own orbit / park / ease is over). Uses the real rAF, so call it BEFORE startStepping(). Times out (rejects) after `timeout` ms.
export const stillCamera = (page, { frames = 12, ms = 300, timeout = 120000 } = {}) => page.evaluate(([frames, ms, timeout]) => new Promise((res, rej) => {
  const cam = () => { const c = window.__dbg.camera; c.updateMatrixWorld(true); return c.matrixWorld.elements.map((x) => x.toFixed(5)).join(','); };
  let prev = cam(), since = performance.now(), n = 0; const start = since;
  const tick = () => { const cur = cam(), now = performance.now(); if (cur !== prev) { prev = cur; since = now; n = 0; } else n++;
    if (n >= frames && now - since >= ms) return res(true); if (now - start > timeout) return rej(new Error('camera never held still')); requestAnimationFrame(tick); };
  requestAnimationFrame(tick); }), [frames, ms, timeout]);
// READY SIGNAL after a viewport change: the page has seen the new size (window and canvas), then two real frames have run.
export const resized = (page, w, h) => page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h && Math.abs(window.__dbg.renderer.domElement.clientWidth - w) < 2 && Math.abs(window.__dbg.renderer.domElement.clientHeight - h) < 2, [w, h], { timeout: 30000, polling: 50 })
  .then(() => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
// READY SIGNAL for the stepped clock: step(30) batches until the page's camera is identical across two batches that are >= 100 ms of real time apart (the page's own easing runs on the real clock too). Max 120 s.
export async function stepsUntilStill(step, { timeout = 120000 } = {}) {
  const t0 = Date.now(); let prev = null, same = 0, tPrev = 0;
  for (;;) {
    await step(30);
    const cur = await step.page.evaluate(() => { const c = window.__dbg.camera; c.updateMatrixWorld(true); return c.matrixWorld.elements.map((x) => x.toFixed(5)).join(','); });
    if (cur === prev && Date.now() - tPrev >= 100) { if (++same >= 2) return; } else { same = 0; if (cur !== prev) tPrev = Date.now(); }
    prev = cur; if (Date.now() - t0 > timeout) throw new Error('camera never held still under the stepper');
    await new Promise((r) => setTimeout(r, 100));   // poll interval of the ready loop, not a fixed pause: the loop ends on the camera condition
  }
}
// READY SIGNAL: the guitar group, the amp and the canvas size (what the amp placement search reads) have not changed for `frames` real frames and `ms` ms. (The home camera may keep drifting; this does not wait for it.)
export const stillScene = (page, { frames = 20, ms = 500, timeout = 120000 } = {}) => page.evaluate(([frames, ms, timeout]) => new Promise((res, rej) => {
  const snap = () => { const d = window.__dbg, a = window.__ampHandle && window.__ampHandle.object3d; d.G.updateMatrixWorld(true); if (a) a.updateMatrixWorld(true);
    return d.G.matrixWorld.elements.concat(a ? a.matrixWorld.elements : [], [d.renderer.domElement.width, d.renderer.domElement.height]).map((x) => (+x).toFixed(4)).join(','); };
  let prev = snap(), since = performance.now(), n = 0; const start = since;
  const tick = () => { const cur = snap(), now = performance.now(); if (cur !== prev) { prev = cur; since = now; n = 0; } else n++;
    if (n >= frames && now - since >= ms) return res(true); if (now - start > timeout) return rej(new Error('scene never held still')); requestAnimationFrame(tick); };
  requestAnimationFrame(tick); }), [frames, ms, timeout]);
