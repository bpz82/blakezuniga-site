#!/usr/bin/env node
// scripts/check-smoke.mjs - SMOKE check (Dec 19 2026 overhaul, Blake approved).
// ONE pre-launch local headless-browser pass, $0:
//   (a) zero HTTP 404s, including /favicon.ico
//   (b) zero console errors / uncaught page errors
//   (c) clicking a real control ("Explore the Guitar") produces a visible state change
//   (d) the 3D WebGL canvas renders a real, non-blank frame (pixel variance)
// Always closes the browser and the local server (finally).
// Usage: node scripts/check-smoke.mjs      Exit 0 = PASS, 1 = FAIL.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.now();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };
const lines = [];
const say = (s) => { lines.push(s); console.log(s); };
let server = null, browser = null;
let ok = true;
const fail = (s) => { ok = false; say('  FAIL ' + s); };
const pass = (s) => say('  PASS ' + s);

try {
  server = await new Promise((res) => {
    const s = http.createServer((q, r) => {
      let u = decodeURIComponent(q.url.split('?')[0]);
      if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, u);
      if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end('not found'); }
      r.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(f).pipe(r);
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const { chromium } = await import(process.env.PW || '/workspace/website/node-checks/node_modules/playwright-core/index.mjs');
  const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
  browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const notFound = [], consoleErrors = [], pageErrors = [];
  page.on('response', (r) => { if (r.status() === 404) notFound.push(r.url().replace(base, '/')); });
  page.on('requestfailed', (r) => consoleErrors.push('request failed: ' + r.url().replace(base, '/') + ' ' + (r.failure() || {}).errorText));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e).slice(0, 200)));

  await page.goto(base, { waitUntil: 'load', timeout: 60000 });
  // Wait until the scene says it is ready and the intro reveal is done (or 90 s).
  await page.waitForFunction(() => document.body.classList.contains('zg-ready'), null, { timeout: 90000 }).catch(() => {});
  await page.waitForFunction(() => document.body.classList.contains('zg-reveal-done') || (document.documentElement.dataset.reveal === 'done'), null, { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(4000);
  // Ask for /favicon.ico explicitly too, the way a browser tab does.
  const favStatus = await page.evaluate(async () => (await fetch('/favicon.ico', { cache: 'no-store' })).status);

  // (d) 3D frame: screenshot the canvas as composited on screen, measure pixel variance inside the page.
  const canvasInfo = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    if (!c) return null;
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    return { w: c.width, h: c.height, visible: getComputedStyle(c).opacity + '/' + getComputedStyle(c).visibility, ctxLost: gl ? gl.isContextLost() : null };
  });
  let frame = null;
  const shot = await page.screenshot({ type: 'png' });
  frame = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0);
    // centre band of the screen where the guitar sits, avoiding the bottom tile row
    const x0 = Math.floor(img.width * 0.2), x1 = Math.floor(img.width * 0.8), y0 = Math.floor(img.height * 0.15), y1 = Math.floor(img.height * 0.75);
    const d = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
    let n = 0, sum = 0, sum2 = 0, lit = 0; const colors = new Set();
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      n++; sum += l; sum2 += l * l; if (l > 24) lit++;
      colors.add((d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3));
    }
    const mean = sum / n, variance = sum2 / n - mean * mean;
    return { mean: +mean.toFixed(2), stddev: +Math.sqrt(variance).toFixed(2), litFraction: +(lit / n).toFixed(4), distinctColors: colors.size };
  }, shot.toString('base64'));
  if (process.env.SMOKE_SHOT) fs.writeFileSync(process.env.SMOKE_SHOT, shot);

  // (c) click a real control and check the visible result.
  const stateBefore = await page.evaluate(() => ({ mode: document.body.dataset.mode, exploreVisible: !!document.getElementById('zg-explore') && getComputedStyle(document.getElementById('zg-explore')).display !== 'none' && getComputedStyle(document.getElementById('zg-explore')).visibility !== 'hidden', homeVisible: (() => { const h = document.getElementById('zg-home'); return !!h && h.getClientRects().length > 0 && getComputedStyle(h).visibility !== 'hidden' && +getComputedStyle(h).opacity > 0; })() }));
  await page.click('#zg-explore', { timeout: 15000 });
  const changed = await page.waitForFunction(() => document.body.dataset.mode === 'walk', null, { timeout: 20000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(2500);
  const stateAfter = await page.evaluate(() => ({ mode: document.body.dataset.mode, homeVisible: (() => { const h = document.getElementById('zg-home'); return !!h && h.getClientRects().length > 0 && getComputedStyle(h).visibility !== 'hidden' && +getComputedStyle(h).opacity > 0; })() }));

  // verdicts
  if (notFound.length === 0 && favStatus === 200) pass(`(a) zero 404s (explicit /favicon.ico -> ${favStatus})`);
  else fail(`(a) 404s: ${[...new Set(notFound)].join(', ') || 'none in page load'}; explicit /favicon.ico -> ${favStatus}`);
  if (consoleErrors.length === 0 && pageErrors.length === 0) pass('(b) zero console errors / uncaught page errors');
  else fail(`(b) console errors: ${consoleErrors.join(' | ') || 'none'}; page errors: ${pageErrors.join(' | ') || 'none'}`);
  if (changed && stateBefore.mode !== 'walk' && stateAfter.mode === 'walk' && stateAfter.homeVisible)
    pass(`(c) click "Explore the Guitar": body mode '${stateBefore.mode}' -> '${stateAfter.mode}', Home button now visible = ${stateAfter.homeVisible}`);
  else fail(`(c) click "Explore the Guitar" did not produce the expected change: before=${JSON.stringify(stateBefore)} after=${JSON.stringify(stateAfter)} changed=${changed}`);
  if (canvasInfo && frame && frame.stddev > 5 && frame.litFraction > 0.01 && frame.distinctColors > 20)
    pass(`(d) 3D canvas ${canvasInfo.w}x${canvasInfo.h} rendered a non-blank frame: stddev ${frame.stddev}, lit pixels ${(frame.litFraction * 100).toFixed(1)}%, ${frame.distinctColors} distinct colours`);
  else fail(`(d) 3D frame blank or missing: canvas=${JSON.stringify(canvasInfo)} frame=${JSON.stringify(frame)}`);
} catch (e) {
  fail('smoke crashed: ' + (e && e.stack || e));
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) await new Promise((r) => server.close(r));
}
console.log(`SMOKE ${ok ? 'PASS' : 'FAIL'}  (${((Date.now() - T0) / 1000).toFixed(1)} s)`);
process.exit(ok ? 0 : 1);
