// t689u MEASUREMENT CHANGE (Blake t689u, 12:31 PM ET Dec 2 2026: "turn down the sensitivity 2 or 3 notches" -- the look-around, not the
// app row): GUITAR_ORBIT sensTouch / sensMouse 0.0048 / 0.0026 -> 0.00288 / 0.00156 (0.6x). The af8164b snapshot was taken at the old
// sensitivities, so (B)'s unchanged 1e-12 frame gate now runs on a temp copy of zuniga-philosophy/ + shared/ with ONLY those two literals
// put back (exact single replace, else FAIL); new (B) rows: the real tree equals that copy exactly up to the first drag, and the first
// drag moves the camera the same way but less. (A) also forbids the new literals 0.00288 / 0.00156 in zp-orbit.js (tightened). Signs,
// dragK, spin, damp, pitch limits, the snapshot file and (C) are unchanged. Earlier history kept below.
// t640u step 13 MEASUREMENT CHANGE (Decision 10, Blake 7:58 PM ET Dec 1 2026: the notebook's drag and idle spin shift the screen the
// same way as the guitar's; zp-orbit.js now hands { ...GUITAR_ORBIT, frame: 'object' }, CONFIG ONLY). Tight, nothing loosened:
//   (A) the orbit row now expects exactly NOTEBOOK_ORBIT = Object.freeze({ ...GUITAR_ORBIT, frame: 'object' }) passed to createOrbit, no
//       other spread / override, pitch not nulled (step 12 expected the camera frame and no spread).
//   (B) every frame's camera position equals af8164b with x MIRRORED about the look target (pos.x - look.x === -(snap), 1e-12); pos y / z,
//       look target, aspect and the setSize / render order stay exactly equal. frame 'object' negates yaw only, so sin(yaw) flips and
//       cos(yaw) does not: this is the whole and only change.
//   (C) the pixel sha256 at t = 2 s (before any drag or spin: yaw 0, x 0) stays equal. The two margin-centroid sign rows are DROPPED
//       (logged only): they are even in yaw at the start pose (review-step12-out.md nit) and superseded by checks/t640u-orbit-direction.mjs,
//       which measures the screen-shift sign of the pad's near band against the guitar's on the real pages.
//   Plants: P3 is now the reverse sign drift (frame 'camera', the af8164b signs).
// t640u-zp-adopts-shared (t640u module PLAN step 12, rev 3.1 :485: ZP adopts shared/).
// Protects: the Zuniga Philosophy page builds its stage, orbit and notebook skin through shared/, with NO behaviour change vs af8164b.
// (A) Node, structure:
//   - zuniga-philosophy/notebook.skin.js exists, default-exports { id 'notebook', base, textures, canvas.paper { desktop 1536, phone 1024 }, budget }
//   - shared/models.js MODELS has a 'notebook' row: owner zuniga-philosophy/zp-landing.js, skin zuniga-philosophy/notebook.skin.js, motion GUITAR_ORBIT
//   - zp-scene.js is a THIN WRAPPER: imports ../shared/stage.js and calls it with post: false + deps { THREE }; keeps the THREE re-export,
//     HOME_L, pixelRatioFor and the 5-argument caller shape; builds nothing itself (no new THREE.*, no lights / PMREM / materials)
//   - zp-orbit.js calls shared/orbit.js createOrbit(NOTEBOOK_ORBIT = { ...GUITAR_ORBIT, frame: 'object' }) (step 13 MC) and has no
//     drag / spin / damp maths of its own
//   - zp-landing.js reads the paper canvas width with canvasSize(NOTEBOOK_SKIN, 'paper', mobile) (tier = ZP `mobile`, Decision 9 not applied)
// (B) Node, behaviour: the REAL page (checks/t640u-zp-harness.mjs: real zp-*.js + shared/*.js, recording three stand-in) driven at a fixed
//     dt through entrance, a touch drag right+down, a mouse drag left, idle spin: every frame's camera position / look target / aspect,
//     the setSize / setPixelRatio / render order and the pad canvas width equal checks/t640u-zp-snapshot-af8164b.json (captured on a clean
//     af8164b copy), camera x mirrored about the look target (step 13 MC). Exact equality (1e-12).
// (C) Browser (Playwright chromium, swiftshader, local static server, real three from the importmap CDN), /zuniga-philosophy/ at 393x852
//     (touch, dpr 3) and 1280x800 (mouse, dpr 1): requestAnimationFrame is driven by a fixed clock (test-only init script; WebGL contexts get
//     preserveDrawingBuffer so the canvas can be read back). sha256 of the WebGL canvas pixels after the entrance (t = 2 s) equals the snapshot
//     (grain is the CSS overlay, not in the canvas). The red-margin-vs-paper-centroid signs after a drag / 6 s spin are logged only
//     (step 13 MC: dropped as gates, superseded by checks/t640u-orbit-direction.mjs).
// Plants (checks/logs/t640u-zp-adopts-shared-plants.log): notebook.skin.js missing; zp-scene.js not calling shared/stage.js (old mirror
//   restored); a sign drift (zp-orbit.js frame 'camera', the af8164b signs; step 13 MC); a look drift (shared stage exposure). Each FAILs.
// Usage: node checks/t640u-zp-adopts-shared.mjs [--root <dir>] [--no-browser] [--capture <snapshot.json>]
//        node checks/t640u-zp-adopts-shared.mjs --series <root> <case>   (internal: one harness page per process, prints JSON)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SNAP_REV = 'af8164b';
const SNAP_PATH = path.join(HERE, `t640u-zp-snapshot-${SNAP_REV}.json`);
const argv = process.argv.slice(2);
const CASES = {
  phone: { touch: true, hero: { w: 393, h: 452 }, main: { w: 393, h: 852 } },
  desktop: { touch: false, hero: { w: 1280, h: 520 }, main: { w: 1280, h: 800 } },
};

// ---------- internal: one series per process ----------
if (argv[0] === '--series') {
  const root = path.resolve(argv[1]), c = CASES[argv[2]];
  const { bootPage } = await import(pathToFileURL(path.join(HERE, 't640u-zp-harness.mjs')).href);
  const widths = [];
  const page = await bootPage(root, { ...c, reduced: false });
  const cam = () => { const k = page.log.camera; return k ? [...k.pos, ...k.look, k.aspect] : null; };
  const out = { ready: page.ready, loadErr: page.loadErr ? String(page.loadErr) : null, boot: page.log.calls.filter((s) => /^(setSize|setPixelRatio|render)/.test(s)), frames: [] };
  const rec = (calls) => out.frames.push({ cam: cam(), calls: calls.filter((s) => /^(setSize|setPixelRatio|render)/.test(s)).join(',') });
  for (let i = 0; i < 70; i++) rec(page.frame(16));                          // entrance (900 ms) + float
  page.pointer('pointerdown', { clientX: 100, clientY: 100, pointerType: c.touch ? 'touch' : 'mouse' });
  for (let i = 1; i <= 6; i++) { page.pointer('pointermove', { clientX: 100 + 15 * i, clientY: 100 + 4 * i, pointerType: c.touch ? 'touch' : 'mouse' }); rec(page.frame(16)); }
  page.pointer('pointerup', {});
  for (let i = 0; i < 30; i++) rec(page.frame(16));
  page.pointer('pointerdown', { clientX: 300, clientY: 100, pointerType: 'mouse' });
  for (let i = 1; i <= 4; i++) { page.pointer('pointermove', { clientX: 300 - 20 * i, clientY: 100 - 3 * i, pointerType: 'mouse' }); rec(page.frame(16)); }
  page.pointer('pointerup', {});
  for (let i = 0; i < 420; i++) rec(page.frame(16));                         // > 3 s delay + 2 s ease: idle spin
  page.hero.clientHeight += 40; page.fireResize(page.hero); rec(page.frame(16)); rec(page.frame(16));
  out.pr = page.log.renderer ? page.log.renderer.getPixelRatio() : null;
  out.warns = page.warns.filter((w) => !/title font/.test(w));
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

let root = path.resolve(HERE, '..'), browserOn = true, capture = null;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--root') root = path.resolve(argv[++i]);
  else if (argv[i] === '--no-browser') browserOn = false;
  else if (argv[i] === '--capture') capture = path.resolve(argv[++i]);
}
let fails = 0;
const ok = (cond, name, d) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${d ? ' — ' + d : ''}`); if (!cond) fails++; return cond; };
const rd = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch (_) { return ''; } };
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
const imp = async (p) => { try { return await import(pathToFileURL(path.join(root, p)).href + '?t=' + Date.now()); } catch (e) { return { __err: e }; } };

// ---------- (A) structure ----------
if (!capture) {
  const sk = await imp('zuniga-philosophy/notebook.skin.js');
  const S = sk.default;
  ok(!sk.__err && !!S && S.id === 'notebook' && typeof S.base === 'string' && S.textures && typeof S.textures === 'object' && S.canvas && S.canvas.paper
    && S.canvas.paper.desktop === 1536 && S.canvas.paper.phone === 1024 && S.budget && typeof S.budget === 'object',
  '(A) zuniga-philosophy/notebook.skin.js default-exports the notebook manifest (paper canvas 1536 desktop / 1024 phone)', sk.__err ? String(sk.__err.message).split('\n')[0] : '');
  const M = await imp('shared/models.js');
  const nb = !M.__err && (M.MODELS || []).find((m) => m.id === 'notebook');
  ok(!!nb && nb.owner === 'zuniga-philosophy/zp-landing.js' && nb.skin === 'zuniga-philosophy/notebook.skin.js' && nb.motion === 'GUITAR_ORBIT' && !!nb.layoutKey
    && fs.existsSync(path.join(root, nb.owner)) && fs.existsSync(path.join(root, nb.skin)), '(A) shared/models.js MODELS has the notebook row (owner zp-landing.js, skin notebook.skin.js, motion GUITAR_ORBIT)');
  const scene = strip(rd('zuniga-philosophy/zp-scene.js'));
  ok(/import\s*\{\s*setupStage as (\w+)\s*\}\s*from\s*'\.\.\/shared\/stage\.js'/.test(scene) && /sharedStage\(renderer, scene, camera, focus, \{[^}]*post: false[^}]*deps: \{ THREE \}/.test(scene),
    '(A) zp-scene.js calls shared/stage.js setupStage with post: false and deps { THREE }');
  ok(/export \{ THREE \}/.test(scene) && /export const HOME_L = [\d.]+;/.test(scene) && /export function pixelRatioFor\(mobile\)/.test(scene) && /export const setupStage = \(renderer, scene, camera, focus, mobile\) =>/.test(scene),
    '(A) zp-scene.js keeps the caller shape: THREE re-export, HOME_L, pixelRatioFor, setupStage(renderer, scene, camera, focus, mobile)');
  ok(!/new THREE\.|PMREMGenerator|SpotLight|HemisphereLight|toneMapping|shadowMap|\bfunction setupStage\b|renderer\.render\(/.test(scene),
    '(A) zp-scene.js is a thin wrapper (builds nothing: no new THREE.*, lights, PMREM, renderer settings or render call of its own)');
  const orb = strip(rd('zuniga-philosophy/zp-orbit.js'));
  ok(/from '\.\.\/shared\/orbit\.js'/.test(orb) && /const NOTEBOOK_ORBIT = Object\.freeze\(\{ \.\.\.GUITAR_ORBIT, frame: 'object' \}\);/.test(orb) && /sharedOrbit\(NOTEBOOK_ORBIT, \{ yaw, pitch \}\)/.test(orb)
    && (orb.match(/\.\.\./g) || []).length === 1 && (orb.match(/frame:/g) || []).length === 1 && !/sharedOrbit\(GUITAR_ORBIT|pitch:\s*null/.test(orb)
    && !/[-+]=\s*-?\s*dx|Math\.exp|u \* u \* \(3 - 2 \* u\)|0\.0048|0\.0026|0\.00288|0\.00156|0\.032/.test(orb),
  "(A) zp-orbit.js = shared/orbit.js createOrbit(NOTEBOOK_ORBIT = { ...GUITAR_ORBIT, frame: 'object' }) (step 13 MC: config only, pitch kept), no maths of its own");
  const land = strip(rd('zuniga-philosophy/zp-landing.js'));
  ok(/import NOTEBOOK_SKIN from '\.\/notebook\.skin\.js'/.test(land) && /import \{ canvasSize \} from '\.\.\/shared\/skin\.js'/.test(land) && /buildPad\(THREE, k, maxAniso, canvasSize\(NOTEBOOK_SKIN, 'paper', mobile\)\)/.test(land)
    && /const mobile = touch \|\| Math\.min\(screen\.width, screen\.height\) < 600;/.test(land),
  "(A) zp-landing.js reads the paper size via canvasSize(NOTEBOOK_SKIN, 'paper', mobile); ZP's own touch-OR-small mobile rule unchanged (Decision 9 not applied)");
}

// ---------- (B) Node fixed-dt series ----------
const series = (r, k) => { try { return JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--series', r, k], { maxBuffer: 1 << 26, timeout: 60000 })); } catch (e) { return { err: String(e.message).split('\n')[0] }; } };
const measured = { node: {}, browser: {} };
for (const k of Object.keys(CASES)) measured.node[k] = series(root, k);
const snap = capture ? null : (() => { try { return JSON.parse(fs.readFileSync(SNAP_PATH, 'utf8')); } catch (_) { return null; } })();
if (!capture) ok(!!snap && snap.rev === SNAP_REV, `(B) snapshot ${path.relative(root, SNAP_PATH)} present, captured on ${SNAP_REV}`);
const close = (a, b) => (a === b) || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-12);
// t689u MC: the af8164b snapshot was taken at the old sensitivities. The full 1e-12 gate below now runs on a temp copy of this root's
// zuniga-philosophy/ + shared/ whose shared/orbit.js has ONLY the two t689u literals put back (sensTouch .00288 -> .0048, sensMouse .00156
// -> .0026; exactly one occurrence, else FAIL). The real tree must then equal that copy exactly up to the first drag (boot + 70 frames),
// and every drag frame must move LESS than the copy (the lower sensitivity reached the page). Nothing else is relaxed.
const T689U_NEW = 'sensTouch: .00288, sensMouse: .00156', T689U_OLD = 'sensTouch: .0048, sensMouse: .0026';
const restored = {};
if (!capture && snap) {
  const orbSrc = rd('shared/orbit.js'), hits = orbSrc.split(T689U_NEW).length - 1;
  if (ok(hits === 1, `(B) t689u: shared/orbit.js holds the t689u sensitivities exactly once ("${T689U_NEW}"; found ${hits})`)) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't689u-zp-restored-'));
    for (const d of ['zuniga-philosophy', 'shared']) fs.cpSync(path.join(root, d), path.join(tmp, d), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'shared/orbit.js'), orbSrc.replace(T689U_NEW, T689U_OLD));
    for (const k of Object.keys(CASES)) restored[k] = series(tmp, k);
    fs.rmSync(tmp, { recursive: true, force: true });
    const DRAG0 = 70;   // frames 0..69: entrance + float; frame 70 is the first pointermove
    const off = (f) => (f && f.cam ? Math.hypot(f.cam[0] - f.cam[3], f.cam[2] - f.cam[5]) : NaN);
    for (const k of Object.keys(CASES)) {
      const m = measured.node[k], r = restored[k];
      if (!ok(!m.err && !r.err && m.ready && r.ready, `(B ${k}) t689u: real tree and sensitivity-restored copy both boot`, m.err || r.err || '')) continue;
      let pre = JSON.stringify(m.boot) === JSON.stringify(r.boot) && m.frames.length === r.frames.length;
      for (let i = 0; i < DRAG0 && pre; i++) pre = m.frames[i].calls === r.frames[i].calls && m.frames[i].cam.every((v, j) => close(v, r.frames[i].cam[j]));
      ok(pre, `(B ${k}) t689u: before the first drag (boot + ${DRAG0} frames) the real tree equals the restored copy exactly`);
      const fx = (f) => f.cam[0] - f.cam[3], first = DRAG0 + 5, d1 = fx(m.frames[first]) - fx(m.frames[DRAG0 - 1]), d0 = fx(r.frames[first]) - fx(r.frames[DRAG0 - 1]);
      ok(Math.sign(d1) === Math.sign(d0) && d0 !== 0 && Math.abs(d1) < Math.abs(d0), `(B ${k}) t689u: the first drag moves the camera the same way but less than at the old sensitivity (x shift ${d1.toFixed(6)} vs ${d0.toFixed(6)}; off ${off(m.frames[first]).toFixed(4)})`);
    }
  }
}
if (!capture && snap) {
  for (const k of Object.keys(CASES)) {
    const m = restored[k] || { err: '(t689u) no sensitivity-restored series' }, s = snap.node[k];
    if (!ok(!m.err && m.ready && !m.loadErr, `(B ${k}) page boots in the harness`, m.err || m.loadErr || '')) continue;
    let bad = -1, worst = 0;
    const n = Math.max(m.frames.length, s.frames.length);
    for (let i = 0; i < n && bad < 0; i++) {
      const a = m.frames[i], b = s.frames[i];
      if (!a || !b || a.calls !== b.calls || !a.cam !== !b.cam) { bad = i; break; }
      // step 13 MC: cam = [pos x, y, z, look x, y, z, aspect]; pos.x is compared mirrored about the look target, the rest exactly
      const want = b.cam ? [2 * b.cam[3] - b.cam[0], ...b.cam.slice(1)] : null;
      for (let j = 0; j < (a.cam || []).length; j++) { worst = Math.max(worst, Math.abs(a.cam[j] - want[j])); if (!close(a.cam[j], want[j])) bad = i; }
    }
    ok(bad < 0, `(B ${k}) ${n} fixed-dt frames (entrance, touch drag right+down, mouse drag left, idle spin, resize): camera pos (x mirrored about the look target, step 13 MC) / look / aspect and setSize/render order equal ${SNAP_REV}`,
      bad < 0 ? `worst |diff| ${worst}` : `first differing frame ${bad}: ${JSON.stringify(m.frames[bad])} vs ${JSON.stringify(s.frames[bad])}`);
    ok(JSON.stringify(m.boot) === JSON.stringify(s.boot) && m.pr === s.pr, `(B ${k}) boot setSize / setPixelRatio / render sequence and pixel ratio equal ${SNAP_REV}`, `${m.boot.join(',')} pr ${m.pr} vs ${s.boot.join(',')} pr ${s.pr}`);
  }
}

// ---------- (C) browser ----------
const loadPlaywright = () => {
  for (const base of ['/workspace/website/shared-tools/node-checks/', root + '/', HERE + '/', process.cwd() + '/']) {
    const req = createRequire(base + 'x.js');
    for (const n of ['playwright', 'playwright-core']) { try { return req(n); } catch (_) { } }
  }
  return null;
};
const browserCandidates = () => {
  const out = [], pw = path.join(os.homedir(), '.cache', 'ms-playwright');
  try {
    const dirs = fs.readdirSync(pw).sort((a, b) => (+b.split('-').pop() || 0) - (+a.split('-').pop() || 0));
    for (const d of dirs) if (/^chromium-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-linux64', 'chrome'));
    for (const d of dirs) if (/^chromium_headless_shell-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
  } catch (_) { }
  out.unshift('/usr/bin/google-chrome', '/usr/bin/chromium');
  return out.filter((p) => fs.existsSync(p));
};
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const serve = () => new Promise((res) => {
  const srv = http.createServer((q, r) => {
    let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (_) { }
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); });
  });
  srv.listen(0, '127.0.0.1', () => res(srv));
});
// test-only init script: fixed rAF clock + readable WebGL buffer + a pixel probe (no site global is read or written by the page code)
const INIT = `(() => {
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, o) { if (/webgl/.test(t)) o = Object.assign({}, o, { preserveDrawingBuffer: true }); return gc.call(this, t, o); };
  let q = [], id = 0, now = 1000;
  window.requestAnimationFrame = (cb) => { q.push({ id: ++id, cb }); return id; };
  window.cancelAnimationFrame = (i) => { q = q.filter((r) => r.id !== i); };
  self.zpProbe = {
    tick(n, dt) { for (let i = 0; i < n; i++) { now += dt; const b = q; q = []; for (const r of b) r.cb(now); } return q.length; },
    read() {
      const c = document.querySelector('#zp-hero canvas'); if (!c) return null;
      const w = c.width, h = c.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, w, h).data;
      let yx = 0, yn = 0, rx = 0, rn = 0;
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4, R = d[i], G = d[i + 1], B = d[i + 2];
        if (R > 120 && G > 100 && B < 90 && G > 0.6 * R) { yx += x; yn++; } else if (R > 110 && G < 80 && B < 80 && R > 1.8 * G) { rx += x; rn++; } }
      let s = ''; const bin = []; for (let i = 0; i < d.length; i += 65536) bin.push(String.fromCharCode.apply(null, d.subarray(i, i + 65536))); s = bin.join('');
      return { w, h, px: btoa(s), margin: rn && yn ? (rx / rn - yx / yn) / w : null, yellow: yn, red: rn };
    },
  };
})();`;
if (browserOn) {
  const PW = loadPlaywright();
  if (!ok(!!PW, '(C) Playwright available')) { /* reported */ } else {
    const srv = await serve();
    const base = `http://127.0.0.1:${srv.address().port}`;
    const args = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'];
    let browser = null;
    for (const exe of browserCandidates()) { try { browser = await PW.chromium.launch({ args, executablePath: exe }); break; } catch (_) { } }
    if (!browser) browser = await PW.chromium.launch({ args });
    const BC = { '393': { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, '1280': { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } };
    for (const tag of Object.keys(BC)) {
      const ctx = await browser.newContext({ ...BC[tag], reducedMotion: 'no-preference' });
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(String(e.message)));
      await page.addInitScript(INIT);
      try {
        await page.goto(base + '/zuniga-philosophy/', { waitUntil: 'load', timeout: 60000 });
        await page.waitForFunction(() => document.documentElement.dataset.zpReady === '1' || !!document.querySelector('.zp-fallback'), null, { timeout: 60000, polling: 100 });   // interval polling: the default 'raf' polling would wait on the fixed clock
        await page.evaluate(() => self.zpProbe.tick(125, 16));          // t = 2 s: entrance done, before the 3 s idle delay
        const a = await page.evaluate(() => self.zpProbe.read());
        const box = await page.locator('#zp-hero canvas').boundingBox();
        const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
        await page.mouse.move(cx, cy); await page.mouse.down();
        // drag step: 12 px at 393 (touch sens: ~0.55 rad); 40 px at 1280 (mouse sens 0.0026: ~1 rad, so the margin shift on the small
        // desktop pad clears the ~0.01 sampling jitter of its thin red line; 12 px read 0 there on af8164b too)
        const step = tag === '1280' ? 40 : 12;
        for (let i = 1; i <= 8; i++) { await page.mouse.move(cx + step * i, cy); await page.evaluate(() => self.zpProbe.tick(1, 16)); }
        await page.mouse.up();
        await page.evaluate(() => self.zpProbe.tick(40, 16));
        const b = await page.evaluate(() => self.zpProbe.read());
        await page.evaluate(() => self.zpProbe.tick(375, 16));          // 6 s idle: delay 3 s + ease 2 s + 1 s spin
        const c = await page.evaluate(() => self.zpProbe.read());
        const sha = a ? crypto.createHash('sha256').update(Buffer.from(a.px, 'base64')).digest('hex') : null;
        const sg = (x, y) => (x == null || y == null ? null : Math.sign(Math.round((y - x) * 1e4)));
        measured.browser[tag] = { size: a ? [a.w, a.h] : null, sha, yellow: a && a.yellow, red: a && a.red, dragSign: a && b ? sg(a.margin, b.margin) : null, spinSign: b && c ? sg(b.margin, c.margin) : null, margins: [a && a.margin, b && b.margin, c && c.margin], errs };
      } catch (e) { measured.browser[tag] = { err: String(e.message).split('\n')[0], errs }; }
      await ctx.close();
      const m = measured.browser[tag];
      console.log(`     (C ${tag}) ${JSON.stringify({ ...m, margins: (m.margins || []).map((v) => v == null ? v : +v.toFixed(5)) })}`);
      if (!capture && snap) {
        const s = snap.browser[tag] || {};
        if (!ok(!m.err && !!m.sha && m.yellow > 1000 && m.red > 20, `(C ${tag}) /zuniga-philosophy/ renders the notebook (WebGL canvas read back)`, m.err || '')) continue;
        ok(m.sha === s.sha && JSON.stringify(m.size) === JSON.stringify(s.size), `(C ${tag}) WebGL canvas pixels at t = 2 s: sha256 equal to ${SNAP_REV} (pixel diff 0)`, `${String(m.sha).slice(0, 16)} ${JSON.stringify(m.size)} vs ${String(s.sha).slice(0, 16)} ${JSON.stringify(s.size)}`);
        console.log(`     (C ${tag}) margin-centroid signs (logged only, step 13 MC; superseded by t640u-orbit-direction): drag ${m.dragSign} spin ${m.spinSign} (${SNAP_REV}: ${s.dragSign} / ${s.spinSign})`);
        ok(m.errs.length === 0, `(C ${tag}) no page errors`, m.errs.join(' | '));
      }
    }
    await browser.close(); srv.close();
  }
}

if (capture) {
  fs.writeFileSync(capture, JSON.stringify({ rev: SNAP_REV, root, capturedAt: new Date().toISOString(), node: measured.node, browser: Object.fromEntries(Object.entries(measured.browser).map(([k, v]) => [k, { size: v.size, sha: v.sha, dragSign: v.dragSign, spinSign: v.spinSign, margins: v.margins, yellow: v.yellow, red: v.red, err: v.err || null }])) }, null, 1) + '\n');
  console.log(`captured ${capture}`);
  process.exit(0);
}
console.log(`${fails ? 'FAIL' : 'PASS'} t640u-zp-adopts-shared${fails ? ` (${fails} failing)` : ''}`);
process.exit(fails ? 1 : 0);
