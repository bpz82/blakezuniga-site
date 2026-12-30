#!/usr/bin/env node
// | t640u-intro-one-value | t640u / t667u | the intro down/fly is one value (INTRO.downS = 1.2 s since t973u) for the word AND the veil/phase clock | `node checks/t640u-intro-one-value.mjs [--root <dir> | --rev <sha>] [--no-browser] [--plants]` (Node + browser ~30-60 s) |
// t640u-intro-one-value (Blake t640u / t667u; module PLAN step 11: H4 intro timing; Decision 13, Blake 4:43 PM ET Dec 1: "the intro is
// 1.5 s everywhere"). Approved look change: index.html's veil / phase clock was DOWN_S = 1.2 while the word's fly (layout/title.js
// FLY_MS = 1500) took 1.5 s, so the reveal reached 'done' about 0.3 s while the word was still moving. Both now read INTRO.downS.
//
// (A) Node, one source:
//   - layout/title.js exports INTRO, frozen, INTRO.downS === EXPECT_DOWN_S (1.2 since t973u; imported for real, the way t457u-title-amp-world does);
//   - title.js's fly reads INTRO.downS * 1000 and holds no FLY_MS name and no 1500 literal;
//   - index.html's guitar script imports { INTRO } from './layout/title.js' exactly once, holds no DOWN_S name, and its phase clock
//     uses phaseU(INTRO.downS) at both sites (down lerp + blob shadow), with no phaseU(<number>) for the down phase;
//   - nowhere else in the site (.js / .html outside checks/) declares DOWN_S or a downS value, and no file but title.js defines INTRO.
//     (amp13/amp-walk.js FLY_MS = 1400 is the amp walk camera fly, not the intro: excluded by file + name.)
//   - IN_S 0.7 / HOLD_S 0.45 / QUICK_S 0.35 (index.html) and IN_MS 700 (title.js) are still there unchanged (not in scope).
// (B) Browser (Playwright chromium, software GL, local static server), / at 1280x800, no input (no skip), reduced motion off. An init
//     script pins a frame-locked virtual clock (performance.now + rAF timestamp advance exactly 1000/30 ms per frame) and samples on
//     every animation frame the ZUNIGA mesh (parent of 'zg-tagline') projected to the screen
//     (NDC x, y) and its scale, and records the zg:reveal 'down' and 'done' times (performance.now in the event). Settle time = the
//     last sample whose pose differs (NDC > 1e-4 or scale rel > 1e-4) from the pose 1.2 s after done, minus doneT.
//     PASS: the word stops moving within one pinned frame of 'done' (settle - done <= 33.3 ms) and the down -> done interval
//     is EXPECT_DOWN_S * 1000 ms (+- one pinned frame). FAIL before: the word still moves ~0.3 s after done (down -> done ~1200 ms).
// --plants: copies of this tree with (1) index.html back to a local `const DOWN_S = 1.2` (ignores INTRO), (2) title.js back to its own
//     FLY_MS = 1500 literal, (2b) INTRO.downS = 1.5 (not the pinned value), (3) no INTRO export: each must FAIL (child run; static only unless --plants-browser).
//
// Fails before (HEAD 956730f copy, `--rev 956730f`): checks/logs/t640u-intro-one-value-step11-before.log
// Passes after (t640u-build step 11): checks/logs/t640u-intro-one-value-step11-after.log; plants: -step11-plants.log
const EXPECT_DOWN_S = 1.2;   // t973u: the ONE expected value in this check (was 1.5 under Decision 13); everything below derives from it
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const ai = argv.indexOf('--root');
const root = path.resolve(ai >= 0 ? argv[ai + 1] : path.join(HERE, '..'));
const NO_BROWSER = argv.includes('--no-browser');
const ME = fileURLToPath(import.meta.url);

const copyTree = (fromRev) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 't640u-intro-'));
  if (fromRev) {
    const tar = spawnSync('git', ['-C', path.join(HERE, '..'), 'archive', fromRev], { maxBuffer: 1 << 30 });
    spawnSync('tar', ['-x', '-C', dir], { input: tar.stdout, maxBuffer: 1 << 30 });
  } else {
    fs.cpSync(root, dir, { recursive: true, filter: (s) => !/[\\/](\.git|node_modules)$/.test(s) });
  }
  return dir;
};

// --rev <sha>: run on a clean copy of that commit
const ri = argv.indexOf('--rev');
if (ri >= 0) {
  const dir = copyTree(argv[ri + 1]);
  console.log(`INFO --rev ${argv[ri + 1]}: clean copy at ${dir} (index.html ${fs.existsSync(path.join(dir, 'index.html')) ? 'present' : 'MISSING'})`);
  const r = spawnSync(process.execPath, [ME, '--root', dir, ...argv.filter((a, i) => a === '--no-browser')], { encoding: 'utf8', maxBuffer: 1 << 26 });
  process.stdout.write(r.stdout + r.stderr);
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(r.status === null ? 2 : r.status);
}

// --plants
if (argv.includes('--plants')) {
  const browser = argv.includes('--plants-browser');
  const sub = (s, a, b) => { if (!s.includes(a)) throw new Error('plant anchor missing: ' + a); return s.split(a).join(b); };
  const PLANTS = [
    ['1 index.html local DOWN_S = 1.2 (ignores INTRO)', (d) => {
      const f = path.join(d, 'index.html'); let s = fs.readFileSync(f, 'utf8');
      s = sub(s, "    const QUICK_S = 0.35;\n", "    const DOWN_S = 1.2;\n    const QUICK_S = 0.35;\n");
      s = sub(s, 'phaseU(INTRO.downS)', 'phaseU(DOWN_S)'); fs.writeFileSync(f, s);
    }],
    ['2 title.js own FLY_MS = 1500 literal', (d) => {
      const f = path.join(d, 'layout/title.js'); let s = fs.readFileSync(f, 'utf8');
      s = sub(s, 'const IN_MS = 700,', 'const IN_MS = 700, FLY_MS = 1500,');
      s = sub(s, '(INTRO.downS * 1000)', 'FLY_MS'); fs.writeFileSync(f, s);
    }],
    ['2b INTRO.downS is not the pinned value (1.5)', (d) => {
      const f = path.join(d, 'layout/title.js'); let s = fs.readFileSync(f, 'utf8');
      s = sub(s, `Object.freeze({ downS: ${EXPECT_DOWN_S} })`, 'Object.freeze({ downS: 1.5 })'); fs.writeFileSync(f, s);
    }],
    ['3 missing INTRO export', (d) => {
      const f = path.join(d, 'layout/title.js'); let s = fs.readFileSync(f, 'utf8');
      s = sub(s, 'export const INTRO = ', 'const INTRO = '); fs.writeFileSync(f, s);
    }],
  ];
  let bad = 0;
  for (const [name, plant] of PLANTS) {
    const dir = copyTree(null);
    let r;
    try { plant(dir); r = spawnSync(process.execPath, [ME, '--root', dir, ...(browser ? [] : ['--no-browser'])], { encoding: 'utf8', maxBuffer: 1 << 26 }); }
    catch (e) { r = { status: 99, stdout: 'plant error: ' + e.message + '\n', stderr: '' }; }
    fs.rmSync(dir, { recursive: true, force: true });
    const fl = (r.stdout || '').split('\n').filter((l) => /^FAIL /.test(l));
    const caught = r.status === 1 && fl.length > 0;
    if (!caught) bad++;
    console.log(`${caught ? 'PASS' : 'FAIL'} plant ${name}: child exit ${r.status}${caught ? '; caught by: ' + fl.slice(0, 4).join(' | ') : '\n' + r.stdout + r.stderr}`);
  }
  console.log(bad ? `FAIL t640u-intro-one-value plants (${bad} not caught)` : 'PASS t640u-intro-one-value plants (all caught)');
  process.exit(bad ? 1 : 0);
}

let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); };
const info = (msg) => console.log(`info ${msg}`);
const rd = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch (_) { return null; } };
const count = (s, re) => (s.match(re) || []).length;

// ---------- (A) Node: one source ----------
const title = rd('layout/title.js') || '';
const html = rd('index.html') || '';
{
  globalThis.document = { body: { dataset: { mode: 'show' }, classList: { contains: () => false } }, addEventListener() { } };
  globalThis.window = {}; globalThis.location = { search: '' };
  let mod = null;
  try { mod = await import(pathToFileURL(path.join(root, 'layout/title.js')).href); } catch (e) { info('(A) import layout/title.js threw: ' + e.message); }
  const I = mod && mod.INTRO;
  report(!!I, '(A) layout/title.js exports INTRO');
  report(!!I && Object.isFrozen(I) && I.downS === EXPECT_DOWN_S, `(A) INTRO is frozen and INTRO.downS === ${EXPECT_DOWN_S} (got ${I ? I.downS : 'n/a'}, frozen ${I ? Object.isFrozen(I) : 'n/a'})`);
}
report(/\/\s*\(INTRO\.downS \* 1000\)/.test(title), '(A) title.js fly progress divides by INTRO.downS * 1000');
report(!/\bFLY_MS\b/.test(title) && !/\b1500\b/.test(title), `(A) title.js holds no FLY_MS name and no 1500 literal (FLY_MS ${count(title, /\bFLY_MS\b/g)}, 1500 ${count(title, /\b1500\b/g)})`);
report(count(title, /downS\s*:/g) === 1, `(A) title.js defines downS once (${count(title, /downS\s*:/g)})`);
const impRe = /^import \{ INTRO \} from '\.\/layout\/title\.js';/gm;
report(count(html, impRe) === 1, `(A) index.html imports { INTRO } from './layout/title.js' exactly once (${count(html, impRe)})`);
report(!/\bDOWN_S\b/.test(html), `(A) index.html holds no DOWN_S name (${count(html, /\bDOWN_S\b/g)})`);
report(count(html, /phaseU\(INTRO\.downS\)/g) === 2, `(A) index.html phase clock uses phaseU(INTRO.downS) at both down sites (${count(html, /phaseU\(INTRO\.downS\)/g)})`);
{
  const m = html.match(/\} else if \(phase === 'down'\) \{\n\s*const u = phaseU\(([^)]*)\);/);
  report(!!m && m[1] === 'INTRO.downS', `(A) the 'down' branch's clock is phaseU(INTRO.downS) (got phaseU(${m ? m[1] : 'not found'}))`);
}
// unchanged neighbours (not in scope; they must stay as they were)
report(/const IN_S = 0\.7;/.test(html) && /const HOLD_S = 0\.45;/.test(html) && /const QUICK_S = 0\.35;/.test(html), '(A) index.html IN_S 0.7 / HOLD_S 0.45 / QUICK_S 0.35 unchanged');
report(/const IN_MS = 700,/.test(title), '(A) title.js IN_MS 700 unchanged');
// tree-wide: no second source
{
  const hits = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
      const rel = path.posix.join(d, e.name);
      if (e.isDirectory()) { if (!/^(\.git|node_modules|checks)$/.test(e.name)) walk(rel); continue; }
      if (!/\.(m?js|html)$/.test(e.name)) continue;
      const s = fs.readFileSync(path.join(root, rel), 'utf8');
      if (/\bDOWN_S\b/.test(s)) hits.push(rel + ': DOWN_S');
      if (rel !== 'layout/title.js' && /\bdownS\s*:/.test(s)) hits.push(rel + ': downS:');
      if (rel !== 'layout/title.js' && /\b(const|let|var)\s+INTRO\b|export\s+const\s+INTRO\b/.test(s)) hits.push(rel + ': INTRO definition');
      if (rel !== 'amp13/amp-walk.js' && /\bFLY_MS\b/.test(s)) hits.push(rel + ': FLY_MS');
    }
  };
  walk('.');
  report(hits.length === 0, `(A) one source in the site: no DOWN_S, no second downS / INTRO, no intro FLY_MS outside layout/title.js (amp13/amp-walk.js FLY_MS = amp camera fly, excluded) (${hits.length}${hits.length ? ': ' + hits.join(', ') : ''})`);
}

// ---------- (B) browser: the word stops within one frame of 'done' ----------
const loadPlaywright = () => {
  for (const base of ['/workspace/website/shared-tools/node-checks/', root + '/', HERE + '/', process.cwd() + '/']) {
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
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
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

// In-page probe (check code only, added with addInitScript; not a site global, no __ name).
// Pinned clock (test environment only, the site's easing and clocks are untouched): performance.now() and the rAF timestamp
// become a frame-locked virtual clock that advances exactly STEP ms per animation frame (and does not move between frames),
// so the phase clock (phaseAt / phaseU), title.js's fly (performance.now) and the zg:reveal times all read the same
// deterministic time whatever the real software-GL frame rate (~0.5 s per frame here). Resolution: one STEP.
const STEP = 1000 / 30;
const PROBE = ({ STEP }) => {
  {
    const raf = window.requestAnimationFrame.bind(window);
    let vt = 0, lastTs = -1;
    performance.now = () => vt;
    window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; vt += STEP; } cb(vt); });
  }
  const P = { downT: 0, doneT: 0, doneDetail: null, samples: [], err: null };
  window.t640uIntroProbe = P;
  document.addEventListener('zg:reveal', (e) => {
    const ph = e && e.detail && e.detail.phase, t = performance.now();
    if (ph === 'down' && !P.downT) P.downT = t;
    if (ph === 'done' && !P.doneT) { P.doneT = t; P.doneDetail = JSON.stringify(e.detail); }
  });
  let word = null;
  const tick = () => {
    try {
      const d = window.__dbg;
      if (d && d.scene && d.camera) {
        if (!word || !word.parent) { const tg = d.scene.getObjectByName('zg-tagline'); word = tg && tg.parent && tg.parent.isMesh ? tg.parent : null; }
        if (word) {
          const v = word.position.clone(); word.getWorldPosition(v); v.project(d.camera);
          P.samples.push([performance.now(), v.x, v.y, word.scale.x, document.body.dataset.reveal || '']);
        }
      }
    } catch (e) { P.err = String(e && e.message || e); }
    if (!P.doneT || performance.now() - P.doneT < 1300) requestAnimationFrame(tick);
    else P.finished = true;
  };
  requestAnimationFrame(tick);
};

if (NO_BROWSER) info('(B) browser skipped (--no-browser)');
else {
  const PW = loadPlaywright();
  if (!PW) report(false, '(B) Playwright not found (node-checks / playwright-core)');
  else {
    const srv = await serve();
    const port = srv.address().port;
    const args = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'];
    const within = (ms, p, what) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${what}: no answer in ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(t)); };
    setTimeout(() => { console.log('FAIL (B) watchdog: the browser case did not finish in 280 s'); console.log('FAIL t640u-intro-one-value'); process.exit(1); }, 280000).unref();
    let browser = null, ctx = null;
    try {
      for (const exe of browserCandidates()) { try { browser = await PW.chromium.launch({ args, executablePath: exe }); break; } catch (_) { } }
      if (!browser) browser = await PW.chromium.launch({ args });
      ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' });
      await ctx.addInitScript(PROBE, { STEP });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await within(35000, page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 30000 }), 'goto');
      let ok = true;
      try { await within(240000, page.waitForFunction(() => !!(window.t640uIntroProbe && window.t640uIntroProbe.finished), null, { timeout: 235000, polling: 250 }), 'intro done'); }
      catch (_) { ok = false; }
      const P = await page.evaluate(() => window.t640uIntroProbe || null);
      report(ok && !!P, `(B) the intro reached 'done' and was sampled for 1.3 s after it (done ${P && P.doneT ? 'seen' : 'NOT seen'}${P && P.err ? '; probe error: ' + P.err : ''})`);
      if (ok && P) {
        const S = P.samples, done = P.doneT;
        info(`(B) zg:reveal done detail ${P.doneDetail}; samples ${S.length}`);
        report(!!P.downT, `(B) zg:reveal 'down' seen (not skipped)`);
        const ref = S.filter((s) => s[0] >= done + 1200)[0] || S[S.length - 1];
        const moved = (s) => Math.abs(s[1] - ref[1]) > 1e-4 || Math.abs(s[2] - ref[2]) > 1e-4 || Math.abs(s[3] - ref[3]) / Math.max(1e-9, Math.abs(ref[3])) > 1e-4;
        let last = null; for (const s of S) if (moved(s)) last = s;
        const settle = last ? last[0] - done : -Infinity;
        // frame interval around done: the gap between the samples either side of doneT
        let iB = S.findIndex((s) => s[0] >= done); if (iB < 1) iB = 1;
        const frame = S[iB] && S[iB - 1] ? S[iB][0] - S[iB - 1][0] : 50;
        const gaps = S.slice(1).map((s, i) => s[0] - S[i][0]).filter((g) => g > 0).sort((a, b) => a - b);
        const medGap = gaps.length ? gaps[gaps.length >> 1] : 0;
        const downToDone = done - P.downT;
        const startPose = S.find((s) => s[0] >= P.downT) || S[0];
        info(`(B) pinned clock: ${STEP.toFixed(2)} ms per frame; down -> done ${downToDone.toFixed(1)} ms (pinned); pinned frame gap at done ${frame.toFixed(1)} ms (median ${medGap.toFixed(1)} ms)`);
        info(`(B) word pose at down: ndc (${startPose[1].toFixed(4)}, ${startPose[2].toFixed(4)}) scale ${startPose[3].toFixed(4)}; settled: ndc (${ref[1].toFixed(4)}, ${ref[2].toFixed(4)}) scale ${ref[3].toFixed(4)}`);
        const after = S.filter((s) => s[0] >= done && s[0] <= done + 400).map((s) => `+${(s[0] - done).toFixed(0)}ms(${s[1].toFixed(4)},${s[2].toFixed(4)},${s[3].toFixed(3)},${s[4]})`);
        info(`(B) samples 0..400 ms after done: ${after.join(' ')}`);
        info(`(B) EVIDENCE settle - done = ${last ? settle.toFixed(1) + ' ms' : 'already settled before the first sample'} (last sample that differs from the settled pose at t=${last ? (last[0] - done).toFixed(1) : 'n/a'} ms vs done)`);
        report(settle <= STEP + 0.5, `(B) the word stops moving within one frame of 'done' (last moving sample ${last ? settle.toFixed(1) : '-inf'} ms after done; one pinned frame = ${STEP.toFixed(1)} ms)`);
        report(Math.abs(downToDone - EXPECT_DOWN_S * 1000) <= STEP + 0.5, `(B) the veil/phase clock 'down' -> 'done' takes INTRO.downS = ${EXPECT_DOWN_S * 1000} ms (+- one frame): ${downToDone.toFixed(1)} ms`);
      }
      report(errors.length === 0, `(B) no uncaught page errors (${errors.length}${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''})`);
    } catch (e) { report(false, '(B) browser run: ' + e.message.split('\n')[0]); }
    finally {
      try { if (ctx) await within(10000, ctx.close(), 'close'); } catch (_) { }
      try { if (browser) await within(15000, browser.close(), 'browser.close'); } catch (_) { }
      try { srv.closeAllConnections(); } catch (_) { }
      await new Promise((r) => srv.close(r));
    }
  }
}

console.log(fail ? 'FAIL t640u-intro-one-value' : 'PASS t640u-intro-one-value');
process.exit(fail ? 1 : 0);
