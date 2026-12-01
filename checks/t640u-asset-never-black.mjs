// t640u-asset-never-black (Blake ask t640u / t664u "Go into detangling", PLAN.md rev 3.1 step 1, F1 black-screen fix).
// Protects: a guitar texture that fails to load (or loads very slowly) must never leave a black page.
//   (1) shared/assets.js loadTexture with a stub loader that always errors: resolves null, never rejects, never throws, and retries
//       exactly on RETRY_DELAYS (fake timers); RETRY_DELAYS is [0,1000,2000,4000,8000] and layout/doc.js re-exports the same array.
//   (2) a stub loader that succeeds only after a simulated 40 s: the first attempt is not timed out (no timer, still pending at 40 s,
//       then resolves with the texture); and an error followed by a successful retry calls onLate(texture).
//   (3) browser (Playwright chromium, local static server): / at 1280x800 with assets/top-2048-v2.jpg aborted: the reveal reaches
//       "done", the canvas over the guitar area is not black (screenshot pixels), and no uncaught page errors.
// Runs code only (no source-text matching). Usage: node checks/t640u-asset-never-black.mjs [siteRoot]  (default: this repo).
// Exits nonzero on fail. Runs: Node + browser. Runtime ~55 s on the sandbox (software GL; FAIL on an old tree waits the full 100 s).
// Evidence (new check: FAIL before, PASS after):
//   before (t640u-step0 = 42c407f): checks/logs/t640u-asset-never-black-before.log -> FAIL (exit 1)
//   after  (t640u-build step 1):    checks/logs/t640u-asset-never-black-after.log  -> PASS (exit 0)
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); };
console.log('root: ' + root);

// ---------- fake timers (only setTimeout is used by loadTexture) ----------
const realSetTimeout = globalThis.setTimeout;
let timers = [];
const fakeOn = () => { timers = []; globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms: ms || 0 }); return timers.length; }; };
const fakeOff = () => { globalThis.setTimeout = realSetTimeout; };
const tick = () => new Promise((r) => setImmediate(r));
const runTimers = async (maxMs = Infinity) => {   // runs queued timers in order (and any they queue) whose delay <= maxMs
  const ran = [];
  for (let i = 0; i < 50; i++) {
    const k = timers.findIndex((t) => t.ms <= maxMs);
    if (k < 0) break;
    const [t] = timers.splice(k, 1); ran.push(t.ms); t.fn(); await tick();
  }
  return ran;
};
const track = (p) => { const s = { state: 'pending', value: undefined }; p.then((v) => { s.state = 'resolved'; s.value = v; }, (e) => { s.state = 'rejected'; s.value = e; }); return s; };

let A = null;
try { A = await import(pathToFileURL(path.join(root, 'shared/assets.js')).href); }
catch (e) { report(false, `(1)(2) import shared/assets.js: ${e.code || e.message}`); }

if (A) {
  const THREE = { TextureLoader: class { load(u, ok, p, err) { err(new Error('stub THREE loader')); } } };
  // (1) always errors
  report(JSON.stringify(A.RETRY_DELAYS) === '[0,1000,2000,4000,8000]', `(1) RETRY_DELAYS = ${JSON.stringify(A.RETRY_DELAYS)}`);
  try {
    globalThis.window = globalThis; globalThis.location = { search: '' }; globalThis.localStorage = { getItem: () => null, setItem() { } };
    const D = await import(pathToFileURL(path.join(root, 'layout/doc.js')).href);
    report(D.RETRY_DELAYS === A.RETRY_DELAYS, '(1) layout/doc.js re-exports the one RETRY_DELAYS owned by shared/assets.js');
  } catch (e) { report(false, '(1) import layout/doc.js: ' + e.message); }
  {
    fakeOn();
    let calls = 0, late = 0, threw = null, s = null;
    const errLoader = { load(url, ok, prog, err) { calls++; queueMicrotask(() => err(new Error('404'))); } };
    try { s = track(A.loadTexture(THREE, 'stub/always-404.jpg', { loader: errLoader, onLate: () => { late++; } })); } catch (e) { threw = e; }
    await tick();
    report(!threw && s && s.state === 'resolved' && s.value === null, `(1) always-error loader: resolves null after the first attempt (${threw ? 'threw ' + threw.message : s.state + ' ' + s.value})`);
    const ran = await runTimers();
    fakeOff();
    const want = A.RETRY_DELAYS.slice(1);
    report(JSON.stringify(ran) === JSON.stringify(want), `(1) retries follow RETRY_DELAYS: waited ${JSON.stringify(ran)} (want ${JSON.stringify(want)})`);
    report(calls === A.RETRY_DELAYS.length && s.state !== 'rejected' && late === 0, `(1) ${calls} attempts in all (want ${A.RETRY_DELAYS.length}), never rejected, onLate not called`);
    const row = typeof A.status === 'function' ? A.status().find((r) => r.url === 'stub/always-404.jpg') : null;
    report(!!row && row.ok === false && row.tries === A.RETRY_DELAYS.length && row.late === false, `(1) status() row ${JSON.stringify(row)}`);
  }
  {
    fakeOn();
    let s = null, threw = null;
    const throwLoader = { load() { throw new Error('sync throw'); } };
    try { s = track(A.loadTexture(THREE, 'stub/throws.jpg', { loader: throwLoader, retry: [0] })); } catch (e) { threw = e; }
    await tick(); fakeOff();
    report(!threw && s && s.state === 'resolved' && s.value === null, `(1) a loader that throws: no throw into the caller, resolves null (${threw ? 'threw' : s.state})`);
  }
  // (2) slow success after a simulated 40 s
  {
    fakeOn();
    let calls = 0, pend = null;
    const tex = { isTexture: true, name: 'slow' };
    const slowLoader = { load(url, ok, prog, err) { calls++; pend = ok; } };
    const s = track(A.loadTexture(THREE, 'stub/slow-40s.jpg', { loader: slowLoader }));
    await tick();
    const queued = timers.length;
    await runTimers(40000);   // 40 s pass
    await tick();
    report(queued === 0 && s.state === 'pending' && calls === 1, `(2) first attempt has no timeout: no timer queued (${queued}), still pending after 40 s (${s.state}), 1 request (${calls})`);
    pend(tex); await tick(); fakeOff();
    report(s.state === 'resolved' && s.value === tex, `(2) arrival after 40 s resolves with the texture (${s.state} ${s.value && s.value.name})`);
  }
  {
    fakeOn();
    let calls = 0; const got = [];
    const tex = { isTexture: true, name: 'late' };
    const flaky = { load(url, ok, prog, err) { calls++; const n = calls; queueMicrotask(() => (n < 3 ? err(new Error('net')) : ok(tex))); } };
    const s = track(A.loadTexture(THREE, 'stub/late.jpg', { loader: flaky, onLate: (t) => got.push(t) }));
    await tick();
    const first = s.state + ' ' + s.value;
    await runTimers(); fakeOff();
    const row = A.status().find((r) => r.url === 'stub/late.jpg');
    report(first === 'resolved null' && got.length === 1 && got[0] === tex && calls === 3 && !!row && row.ok && row.late,
      `(2) error, error, success on retry 2: resolved null at once (${first}), onLate(texture) x${got.length}, ${calls} requests, status ${JSON.stringify(row)}`);
  }
}

// ---------- (3) browser ----------
const loadPlaywright = () => {
  for (const base of ['/workspace/website/node-checks/', root + '/', process.cwd() + '/']) {
    const req = createRequire(base + 'x.js');
    for (const n of ['playwright', 'playwright-core']) { try { return req(n); } catch (_) { } }
  }
  return null;
};
const browserCandidates = () => {
  const out = [];
  const pw = path.join(os.homedir(), '.cache', 'ms-playwright');
  try {
    const dirs = fs.readdirSync(pw).sort((a, b) => (+b.split('-').pop() || 0) - (+a.split('-').pop() || 0));
    for (const d of dirs) if (/^chromium-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-linux64', 'chrome'));
    for (const d of dirs) if (/^chromium_headless_shell-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
  } catch (_) { }
  out.unshift('/usr/bin/google-chrome', '/usr/bin/chromium');
  return out.filter((p) => fs.existsSync(p));
};
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml' };
const serve = () => new Promise((res) => {
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    let f = path.join(root, p);
    if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (_) { }
    fs.readFile(f, (e, b) => {
      if (e) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b);
    });
  });
  srv.listen(0, '127.0.0.1', () => res(srv));
});
// minimal PNG decoder (8-bit RGB/RGBA, non-interlaced: what Chromium screenshots are)
const decodePng = (buf) => {
  let o = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break;
    o += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = (x >= bpp && y) ? px[(y - 1) * stride + x - bpp] : 0;
      let v = src[x];
      if (ft === 1) v += a; else if (ft === 2) v += b; else if (ft === 3) v += (a + b) >> 1;
      else if (ft === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c); }
      px[y * stride + x] = v & 255;
    }
  }
  return { w, h, bpp, px };
};

const PW = loadPlaywright();
if (!PW) report(false, '(3) Playwright not found (node-checks / playwright-core)');
else {
  const srv = await serve();
  const port = srv.address().port;
  let browser = null;
  // same flags as the intro-polish probes; /usr/bin/google-chrome with --use-gl=swiftshader is ~5x faster here than ANGLE swiftshader
  const args = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'];
  try {
    for (const exe of browserCandidates()) { try { browser = await PW.chromium.launch({ args, executablePath: exe }); break; } catch (_) { } }
    if (!browser) browser = await PW.chromium.launch({ args });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [], aborted = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/assets/top-2048-v2.jpg*', (r) => { aborted.push(r.request().url()); return r.abort(); });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load', timeout: 30000 });
    let revealed = true;
    try { await page.waitForFunction(() => document.body && document.body.dataset.reveal === 'done', null, { timeout: 100000, polling: 250 }); }   // software GL: the reveal takes ~50 s here
    catch (_) { revealed = false; }
    await page.waitForTimeout(500);
    report(aborted.length >= 1, `(3) assets/top-2048-v2.jpg was requested and aborted (${aborted.length}x)`);
    report(revealed, `(3) the reveal reached "done" with the top photo blocked (data-reveal=${await page.evaluate(() => document.body.dataset.reveal || '')})`);
    // canvas pixels over the guitar area (the guitar is centred: middle 50% x 60% of the 1280x800 view)
    const img = decodePng(await page.screenshot({ type: 'png' }));
    let lit = 0, n = 0, sum = 0;
    for (let y = Math.round(img.h * 0.2); y < img.h * 0.8; y += 4) for (let x = Math.round(img.w * 0.25); x < img.w * 0.75; x += 4) {
      const i = (y * img.w + x) * img.bpp, m = Math.max(img.px[i], img.px[i + 1], img.px[i + 2]);
      n++; sum += img.px[i] + img.px[i + 1] + img.px[i + 2]; if (m > 40) lit++;
    }
    const frac = lit / n;
    report(frac > 0.05, `(3) guitar area is not black: ${(100 * frac).toFixed(1)}% of ${n} sampled pixels have a channel > 40 (mean ${(sum / n / 3).toFixed(1)}; need > 5%)`);
    if (process.env.T640U_SHOT) await page.screenshot({ path: process.env.T640U_SHOT });
    report(errors.length === 0, `(3) no uncaught page errors (${errors.length}${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''})`);
  } catch (e) {
    report(false, '(3) browser run: ' + e.message.split('\n')[0]);
  } finally {
    try { if (browser) await browser.close(); } catch (_) { }
    try { srv.closeAllConnections(); } catch (_) { }
    await new Promise((r) => srv.close(r));
  }
}

console.log(fail ? 'FAIL t640u-asset-never-black' : 'PASS t640u-asset-never-black');
process.exit(fail ? 1 : 0);
