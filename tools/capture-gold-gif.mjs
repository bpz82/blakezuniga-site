#!/usr/bin/env node
/*
 * tools/capture-gold-gif.mjs (t718u, Blake: the animated gold title GIF for the email hero). DEV TOOL, not shipped logic.
 *
 * What it does
 *   1. serves this worktree on 127.0.0.1 (http, localhost only, nothing is written to the repo except the three outputs below);
 *   2. launches Chromium with software GL (SwiftShader: --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader);
 *   3. opens emails/gold-title-capture.html (one module script: shared/gold-title-scene.js on the dark stage);
 *   4. for frame i of CAPTURE.frames, dispatches 'zp-gold-capture' { i, t } on document, where t = start + i * loop / frames
 *      (start and loop are read from the page, which reads GOLD_SCENE), and reads the canvas back as PNG;
 *   5. writes the frames to a temp folder, copies frame 0 to the poster, and assembles the GIF with ffmpeg (palettegen/paletteuse).
 *
 * Re-capture (one command, from the worktree root; needs ffmpeg on PATH and playwright-core reachable from Node):
 *   node tools/capture-gold-gif.mjs            # full run: frames + poster + GIF (prints progress, exit 0 = written)
 *   node tools/capture-gold-gif.mjs --still 0 /tmp/still.png   # one frame at scene time 0 (to choose the still)
 * Outputs: assets/email/zp-gold-title.gif, assets/email/zp-gold-title-poster.png (paths from shared/zp-hero.js).
 * Browser: the newest ~/.cache/ms-playwright chromium (or chromium_headless_shell); PLAYWRIGHT_CORE=/path/to/playwright-core overrides
 * the package lookup. The scene's three comes from the same CDN importmap as the page (the sandbox reaches it).
 * Exit: 0 written, 1 failed (missing tool, scene error, or GIF over CAPTURE.hardCapBytes), 2 usage.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { ZP_HERO } from '../shared/zp-hero.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ONE frozen object: every capture and GIF constant. The frame size is ZP_HERO's (the email hero), not retyped here.
export const CAPTURE = Object.freeze({
  width: ZP_HERO.width,                  // 600 px hero
  height: ZP_HERO.height,                // 338 px
  frames: 56,                            // one full loop (GOLD_SCENE.loopSeconds = 7 s) at fps: 56 / 8 = 7.0 s, the loop closes on frame 0
  fps: 8,                                // GIF frame rate (delays round to centiseconds; 84 at 12 fps with bayer measured 1.34 MB, over the cap)
  maxColors: 32,                         // palettegen max_colors (GIF palette cap; 64 measured 1.26 MB without dither at 84 frames)
  statsMode: 'diff',                     // palettegen: colour statistics from the changing pixels
  sway: false,                           // the GIF is a gleam loop: the title holds still and the sweep crosses the letters (Blake: "a turn or gleam")
  dither: 'bayer',                       // paletteuse dither (bayer: an ordered pattern, stable frame to frame; 'none' banded the gold)
  bayerScale: 3,                         // bayer pattern scale 0..5 (lower = finer pattern, larger file)
  diffMode: 'rectangle',                 // paleteuse: only re-encode the changed rectangle between frames (size)
  targetBytes: 1024 * 1024,              // over this: a warning
  hardCapBytes: Math.floor(1.2 * 1024 * 1024),   // over this: exit 1
  gif: path.join(ROOT, ZP_HERO.path),
  poster: path.join(ROOT, ZP_HERO.poster),
  framesDir: path.join(ROOT, '.gold-frames'),   // scratch PNG frames (hidden, rewritten on every run; not part of the site)
  page: '/emails/gold-title-capture.html',
  launchArgs: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'],
  readyTimeoutMs: 180000,
});

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.gif': 'image/gif', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((q, r) => {
      let p;
      try { p = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch (_) { r.writeHead(400); return r.end(); }
      if (!p.startsWith(ROOT + path.sep) && p !== ROOT) { r.writeHead(403); return r.end(); }
      fs.readFile(p, (e, b) => {
        if (e) { r.writeHead(404); return r.end(); }
        r.writeHead(200, { 'content-type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
        r.end(b);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

// playwright-core: PLAYWRIGHT_CORE env, else the normal Node lookup (local node_modules, NODE_PATH, global installs)
function loadPlaywright() {
  const req = createRequire(import.meta.url);
  if (process.env.PLAYWRIGHT_CORE) return req(process.env.PLAYWRIGHT_CORE);
  for (const n of ['playwright-core', 'playwright']) { try { return req(n); } catch (_) { /* next */ } }
  throw new Error('playwright-core not found (set PLAYWRIGHT_CORE=/path/to/playwright-core)');
}

// the newest cached Chromium (or headless shell); null = let Playwright pick its own
function browserExecutable() {
  const pw = path.join(os.homedir(), '.cache', 'ms-playwright');
  let dirs = [];
  try { dirs = fs.readdirSync(pw); } catch (_) { return null; }
  const pick = (re, sub, bin) => dirs.filter((d) => re.test(d)).sort((a, b) => (+b.split('-').pop() || 0) - (+a.split('-').pop() || 0))
    .map((d) => path.join(pw, d, sub, bin)).find((p) => fs.existsSync(p)) || null;
  return pick(/^chromium-\d+$/, 'chrome-linux64', 'chrome') || pick(/^chromium_headless_shell-\d+$/, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
}

function log(msg) { process.stdout.write(msg + '\n'); }

async function openPage(pw, server) {
  const base = `http://127.0.0.1:${server.address().port}`;
  const exe = browserExecutable();
  const launchOpts = { args: CAPTURE.launchArgs, ...(exe ? { executablePath: exe } : {}) };
  const browser = await pw.chromium.launch(launchOpts);
  const page = await browser.newPage({ viewport: { width: CAPTURE.width, height: CAPTURE.height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.message ? e.message : e)));
  await page.goto(base + CAPTURE.page + '?sway=' + (CAPTURE.sway ? 1 : 0), { waitUntil: 'load', timeout: CAPTURE.readyTimeoutMs });
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1' || !!document.documentElement.dataset.error, null, { timeout: CAPTURE.readyTimeoutMs, polling: 200 });
  const st = await page.evaluate(() => ({ ready: document.documentElement.dataset.ready === '1', error: document.documentElement.dataset.error || '', loop: Number(document.documentElement.dataset.loop), start: Number(document.documentElement.dataset.start) }));
  if (!st.ready) throw new Error('capture page: ' + (st.error || 'not ready') + (errors.length ? ' / ' + errors[0] : ''));
  return { browser, page, loop: st.loop, start: st.start };
}

// one frame: the page renders scene time t and returns the canvas as PNG bytes
async function grab(page, i, t) {
  const url = await page.evaluate(({ i, t }) => {
    document.dispatchEvent(new CustomEvent('zp-gold-capture', { detail: { i, t } }));
    return document.querySelector('canvas').toDataURL('image/png');
  }, { i, t });
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const args = process.argv.slice(2);
  const server = await serve();
  let pw;
  try { pw = loadPlaywright(); } catch (e) { log('ERROR ' + e.message); server.close(); process.exit(1); }

  if (args[0] === '--still') {
    const t = Number(args[1]); const out = args[2];
    if (!Number.isFinite(t) || !out) { log('usage: --still <seconds> <out.png>'); server.close(); process.exit(2); }
    const { browser, page } = await openPage(pw, server);
    fs.writeFileSync(out, await grab(page, 0, t));
    await browser.close(); server.close();
    log(`still t=${t}s -> ${out}`);
    return;
  }

  if (args[0] === '--gif-only') {          // re-encode the frames already in CAPTURE.framesDir (no browser): tune the GIF settings
    server.close();
    const n = fs.readdirSync(CAPTURE.framesDir).filter((f) => /^f_\d{3}\.png$/.test(f)).length;
    if (n !== CAPTURE.frames) { log(`ERROR: ${n} frames in ${CAPTURE.framesDir}, CAPTURE.frames is ${CAPTURE.frames}: capture first`); process.exit(1); }
    process.exit(encode(n));
  }

  const t0 = Date.now();
  const { browser, page, loop, start } = await openPage(pw, server);
  log(`scene ready: loop ${loop}s, start ${start}s, ${CAPTURE.width}x${CAPTURE.height}, ${CAPTURE.frames} frames at ${CAPTURE.fps} fps`);
  fs.rmSync(CAPTURE.framesDir, { recursive: true, force: true });
  fs.mkdirSync(CAPTURE.framesDir, { recursive: true });

  const N = CAPTURE.frames;
  const firstHash = { v: '' };
  for (let i = 0; i < N; i++) {
    const png = await grab(page, i, start + (i * loop) / N);
    if (i === 0) firstHash.v = sha(png);
    fs.writeFileSync(path.join(CAPTURE.framesDir, `f_${String(i).padStart(3, '0')}.png`), png);
    if (i % 10 === 0 || i === N - 1) log(`frame ${i + 1}/${N} (t=${(start + (i * loop) / N).toFixed(3)}s, ${png.length} B)`);
  }
  // determinism: frame 0 again must be the same pixels (same t, same bytes)
  const again = sha(await grab(page, 0, start));
  log(`determinism: frame 0 repeated -> ${again === firstHash.v ? 'identical' : 'DIFFERENT'}`);
  await browser.close();
  server.close();

  // poster = frame 0 (the best still; see GOLD_SCENE.startS)
  fs.mkdirSync(path.dirname(CAPTURE.gif), { recursive: true });
  fs.copyFileSync(path.join(CAPTURE.framesDir, 'f_000.png'), CAPTURE.poster);
  const code = encode(N);
  log(`total ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(code);
}

// frames -> GIF (ffmpeg: palettegen + paletteuse, looping forever). Returns the exit code.
function encode(N) {
  const t0 = Date.now();
  fs.mkdirSync(path.dirname(CAPTURE.gif), { recursive: true });
  const vf = `split[a][b];[a]palettegen=max_colors=${CAPTURE.maxColors}:stats_mode=${CAPTURE.statsMode}[p];[b][p]paletteuse=dither=${CAPTURE.dither}${CAPTURE.dither === 'bayer' ? ':bayer_scale=' + CAPTURE.bayerScale : ''}:diff_mode=${CAPTURE.diffMode}`;
  const ff = spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(CAPTURE.fps), '-i', path.join(CAPTURE.framesDir, 'f_%03d.png'), '-vf', vf, '-loop', '0', CAPTURE.gif], { encoding: 'utf8' });
  if (ff.status !== 0) { log('ERROR ffmpeg: ' + (ff.stderr || ff.error || 'failed')); return 1; }
  const bytes = fs.statSync(CAPTURE.gif).size;
  log(`GIF ${path.relative(ROOT, CAPTURE.gif)}: ${bytes} B (${(bytes / 1024).toFixed(0)} KB), ${CAPTURE.width}x${CAPTURE.height}, ${N} frames, ${CAPTURE.fps} fps, dither ${CAPTURE.dither}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (bytes > CAPTURE.targetBytes) log('WARNING: over the ~1 MB target');
  if (bytes > CAPTURE.hardCapBytes) { log('ERROR: over the hard cap'); return 1; }
  log(`poster ${path.relative(ROOT, CAPTURE.poster)} (frame 0)`);
  return 0;
}

main().catch((e) => { log('ERROR ' + (e && e.stack ? e.stack : e)); process.exit(1); });
