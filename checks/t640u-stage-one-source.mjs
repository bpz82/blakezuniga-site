#!/usr/bin/env node
// t640u-stage-one-source (Blake t640u / t646u / t667u; module PLAN step 9: F6 home side, F5).
// Protects: the home stage is set up in ONE place, shared/stage.js setupStage (index.html calls it), and moving it there changed
// NOTHING the home page draws. Behaviour only: there is NO text comparison of the moved source.
//
// (A) Node: shared/stage.js exists and exports a function setupStage (it imports nothing, so it loads in Node as is).
//     The reference snapshot checks/t640u-stage-snapshot-a7dba55.json was captured (--capture) on a copy of HEAD a7dba55 (the last
//     tree with the inline setupStage); its recorded sha256 of that copy's index.html must equal `git show a7dba55:index.html`,
//     so the snapshot provably comes from a7dba55 and cannot drift along with a new tree.
// (B) Browser (Playwright chromium, software GL, local static server), / at 1280x800 (desktop: FXAA, 2048 shadow map) and 393x852
//     (phone emulation: hasTouch + isMobile, deviceScaleFactor 1 -> PHONE_TIER, 1024 shadow map, no FXAA). Measured synchronously
//     inside the page's own 'zg:bootready' event (bootFinish, right after BOOT.ready = true: the built guitar, floor and shadow are
//     shown, every program compiled, the amp not yet built), so slow and fast loads are measured at the same moment:
//       lights    every light in the scene in traversal order (type, name, colour, intensity, distance / angle / penumbra / decay,
//                 shadow settings, position, target) and the count per type == snapshot
//       programs  renderer.info.programs at boot-ready (count + each program's name and sha256 of its cacheKey, sorted) == snapshot,
//                 and BOOT.programsAtReady == snapshot. No recompile: the pinned renders below add no program and every
//                 boot-ready material keeps its program (renderer.properties currentProgram).
//       models    mesh count in the scene, visible meshes, meshes under the guitar group, top-level children == snapshot
//       pixels    pinned grain: STAGE.setTime(1.25) (the existing test hook = the FinalShader uTime clock, tOver), the home
//                 stage drawn by STAGE.render() from two fixed camera poses (the HOME_CAMERA orbit pose of the boot loop, and a
//                 low side pose: floor glow, shadow, rims, fog), with the intro's own top-level meshes (ZUNIGA word, its shadow,
//                 the veil) hidden for the shot so the guitar + stage are what is measured; the canvas is read back with
//                 gl.readPixels in the same task. Two test-environment controls make a page load repeatable (neither touches
//                 the site): Math.random is replaced by a fixed-seed xorshift in an init script, because index.html
//                 hw_brushedMap() (the pickup covers' brushed roughness map) draws 1400 random strokes on every load (measured on
//                 the SAME a7dba55 tree without it: ~2.5-6k px of the 1280 home shot under the pickups differ between loads;
//                 module-system-notes/build-t640u/step9-probe2.mjs); and the key light's shadow map is redrawn for every shot
//                 (renderer.shadowMap.needsUpdate), so the shot does not depend on when the boot drew it (autoUpdate is false).
//                 sha256 of the RGBA buffer == snapshot (pixel diff 0). Each pose is drawn twice
//                 and must be identical (repeatable), and a shot at t = 2.5 must differ (the pin really pins the grain).
//                 Camera, visibility, under-fill intensity and the grain clock are restored after the shots, and the shadow map
//                 is flagged for redraw so the page's next frame draws it with everything visible again.
//     No uncaught page errors.
// Plants (each FAILs; checks/logs/t640u-stage-one-source-plants.log, /tmp copies of this tree):
//   (1) light drift: the stage hemisphere light becomes an AmbientLight;  (2) programs drift: the stage's shadow map type
//   VSM -> PCFSoft;  (3) pixel drift at pinned grain: uGrain 0.16 -> 0.17 (a uniform: same lights, same programs);
//   (4) shared/stage.js missing (also the fail-before: the a7dba55 copy).
//
// Usage: node checks/t640u-stage-one-source.mjs [--root <siteRoot>] [--no-browser] [--capture <snapshot.json>]
//   --capture writes the measured values as a snapshot instead of comparing (used once, on the a7dba55 copy).
// Exit 0 PASS, 1 FAIL. Runtime ~2-3 min (both pages at once in software GL; 310 s watchdog); Node part < 1 s.
// Evidence: before (a7dba55 copy, no shared/stage.js): checks/logs/t640u-stage-one-source-before.log -> FAIL (exit 1)
//           after (t640u-build step 9): checks/logs/t640u-stage-one-source-after.log -> PASS (exit 0)
//           snapshot capture run: checks/logs/t640u-stage-one-source-capture-a7dba55.log
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const root = path.resolve(opt('--root') || path.join(HERE, '..'));
const NO_BROWSER = argv.includes('--no-browser');
const CAPTURE = opt('--capture');
const SNAP_REV = 'a7dba55';
const SNAP_PATH = path.join(HERE, `t640u-stage-snapshot-${SNAP_REV}.json`);
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); return ok; };
const info = (msg) => console.log(`info ${msg}`);
console.log('root: ' + root + (CAPTURE ? `  (CAPTURE -> ${CAPTURE})` : ''));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ---------- (A) Node ----------
const stagePath = path.join(root, 'shared/stage.js');
if (!CAPTURE) {
  if (report(fs.existsSync(stagePath), '(A) shared/stage.js exists')) {
    let mod = null;
    try { mod = await import(pathToFileURL(stagePath).href + '?t=' + Date.now()); } catch (e) { report(false, '(A) shared/stage.js imports in Node: ' + e.message.split('\n')[0]); }
    if (mod) report(typeof mod.setupStage === 'function', '(A) shared/stage.js exports function setupStage');
  }
}
let snap = null;
if (!CAPTURE) {
  try { snap = JSON.parse(fs.readFileSync(SNAP_PATH, 'utf8')); } catch (e) { report(false, `(A) snapshot ${path.relative(root, SNAP_PATH)} readable: ${e.message}`); }
  if (snap) {
    let headSha = null;
    try { headSha = sha(execFileSync('git', ['show', `${SNAP_REV}:index.html`], { cwd: HERE, maxBuffer: 64 << 20 })); } catch (e) { info('git show failed: ' + e.message.split('\n')[0]); }
    report(snap.rev === SNAP_REV && !!headSha && snap.indexSha256 === headSha, `(A) snapshot was captured on ${SNAP_REV} (its index.html sha256 ${String(snap.indexSha256).slice(0, 12)} == git show ${SNAP_REV}:index.html ${String(headSha).slice(0, 12)})`);
  }
}

// ---------- (B) browser ----------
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

// In-page probe (check code only, added with addInitScript; not a site global, no __ name). It seeds Math.random (test
// environment, see header), loads shared/orbit.js for the pose maths (index.html modulepreloads the same URL), and measures
// SYNCHRONOUSLY inside the page's own 'zg:bootready' event (dispatched by bootFinish right after BOOT.ready = true), so every
// load is measured at the same moment whatever the machine's speed (a slow load must not let the amp, which builds after
// boot-ready, into the measurement). Pixel buffers are kept and hashed later by COLLECT.
const PROBE = ({ T_PIN, T_OTHER }) => {
  { let s = 0x2545f491; Math.random = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  const P = { done: false, err: null };
  window.t640uStageProbe = P;
  let orbit = null;
  import('/shared/orbit.js').then((m) => { orbit = m; }, (e) => { P.err = 'orbit.js: ' + e.message; });
  document.addEventListener('zg:bootready', () => {
    try {
      const d = window.__dbg, S = d.STAGE, sc = d.scene, R = d.renderer, cam = d.camera, BOOT = window.__zgBoot;
      const r6 = (x) => (typeof x === 'number' ? +x.toPrecision(9) : x);
      const v3 = (v) => v.toArray().map((x) => +x.toFixed(4));
      const lights = [], byType = {};
      sc.traverse((o) => {
        if (!o.isLight) return;
        byType[o.type] = (byType[o.type] || 0) + 1;
        const L = { type: o.type, name: o.name, visible: o.visible, color: o.color.getHexString(), intensity: r6(o.intensity), pos: v3(o.position) };
        if (o.groundColor) L.ground = o.groundColor.getHexString();
        for (const k of ['distance', 'angle', 'penumbra', 'decay']) if (k in o) L[k] = r6(o[k]);
        if (o.target) L.target = v3(o.target.position);
        L.castShadow = o.castShadow;
        if (o.castShadow && o.shadow) Object.assign(L, { shadowMap: [o.shadow.mapSize.x, o.shadow.mapSize.y], shadowRadius: o.shadow.radius, blurSamples: o.shadow.blurSamples, bias: o.shadow.bias, normalBias: o.shadow.normalBias, near: r6(o.shadow.camera.near), far: r6(o.shadow.camera.far) });
        lights.push(L);
      });
      const progKeys = R.info.programs.map((p) => [p.name, p.cacheKey]);
      const progIds0 = R.info.programs.map((p) => p.id);
      const mats0 = {};
      sc.traverse((o) => { for (const m of [].concat(o.material || [])) { const cp = R.properties.get(m).currentProgram; if (cp) mats0[m.uuid] = cp.id; } });
      let meshes = 0, visMeshes = 0, gMeshes = 0;
      sc.traverse((o) => { if (o.isMesh) { meshes++; let v = true; for (let p = o; p; p = p.parent) if (!p.visible) { v = false; break; } if (v) visMeshes++; } });
      d.G.traverse((o) => { if (o.isMesh) gMeshes++; });
      const models = { meshes, visMeshes, gMeshes, topLevel: sc.children.length };
      const memory = { geometries: R.info.memory.geometries, textures: R.info.memory.textures };
      const stageInfo = { shadowType: R.shadowMap.type, toneMapping: R.toneMapping, exposure: R.toneMappingExposure, envIntensity: sc.environmentIntensity, fxaa: !!S.fxaa, passes: S.composer ? S.composer.passes.length : null, uGrain: S.finalPass ? S.finalPass.uniforms.uGrain.value : null, pr: R.getPixelRatio() };
      Object.assign(P, { lights, byType, progKeys, programsAtReady: BOOT.programsAtReady, models, memory, stageInfo, amp7Shown: window.__amp7Shown === true });
      if (!orbit) throw new Error('shared/orbit.js not loaded at boot-ready');
      // pinned shots
      const { HOME_CAMERA, orbitPosition } = orbit;
      const bc = { x: -1.0340960025787354, y: 28.665191942917943, z: -36.53494220074144 }, L = 118.54696740515774;   // index.html's hard-coded guitar focus
      const c = { x: bc.x, y: bc.y, z: bc.z + 6 };
      const Rb = L * 0.95 * Math.max(1, 1.1 / cam.aspect);   // the boot loop's home radius
      const poses = { home: { yaw: HOME_CAMERA.yaw, pitch: HOME_CAMERA.pitch, R: Rb }, low: { yaw: 2.4, pitch: 0.12, R: Rb * 1.25 } };
      const saved = { pos: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, near: cam.near, far: cam.far, under: S.under ? S.under.intensity : null };
      const hide = sc.children.filter((o) => o.isMesh && o !== S.floor && o !== S.catcher && o.visible);
      const gl = R.getContext();
      const shot = (pose, t) => {
        const p = orbitPosition(c, pose.yaw, pose.pitch, pose.R);
        cam.position.set(p.x, p.y, p.z); cam.fov = HOME_CAMERA.fov; cam.near = HOME_CAMERA.near; cam.far = HOME_CAMERA.far;
        cam.lookAt(c.x, c.y, c.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
        R.shadowMap.needsUpdate = true;   // the key light's shadow map is redrawn for the shot (guitar + stage only; see header)
        S.setTime(t); S.render();
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return { w, h, px };
      };
      const shots = {};
      try {
        for (const o of hide) o.visible = false;
        if (S.under) S.under.intensity = 0;
        for (const [k, pose] of Object.entries(poses)) shots[k] = { a: shot(pose, T_PIN), b: shot(pose, T_PIN), o: shot(pose, T_OTHER) };
      } finally {
        for (const o of hide) o.visible = true;
        R.shadowMap.needsUpdate = true;   // the page's next frame redraws its shadow map with everything visible again
        if (S.under) S.under.intensity = saved.under;
        S.setTime(null);
        cam.position.copy(saved.pos); cam.quaternion.copy(saved.q); cam.fov = saved.fov; cam.near = saved.near; cam.far = saved.far; cam.updateProjectionMatrix();
      }
      const progIds1 = R.info.programs.map((p) => p.id);
      const mats1 = {};
      sc.traverse((o) => { for (const m of [].concat(o.material || [])) { const cp = R.properties.get(m).currentProgram; if (cp) mats1[m.uuid] = cp.id; } });
      const matsMoved = Object.keys(mats0).filter((u) => u in mats1 && mats1[u] !== mats0[u]);
      Object.assign(P, { shots, hidden: hide.length, noRecompile: { added: progIds1.filter((id) => !progIds0.includes(id)).length, gone: progIds0.filter((id) => !progIds1.includes(id)).length, mats: Object.keys(mats0).length, matsMoved: matsMoved.length } });
    } catch (e) { P.err = String(e && e.message || e); }
    P.done = true;
  }, { once: true });
};
// After the probe ran: hash program keys and pixel buffers (async) and return plain data.
const COLLECT = async () => {
  const hex = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const P = window.t640uStageProbe;
  const progs = [];
  for (const [n, k] of P.progKeys || []) progs.push(`${n}|${(await hex(new TextEncoder().encode(k))).slice(0, 16)}`);
  progs.sort();
  const shots = {};
  for (const [k, s] of Object.entries(P.shots || {})) {
    const { a, b, o } = s;
    let nz = 0, dOther = 0;
    for (let i = 0; i < a.px.length; i += 4) { if (a.px[i] | a.px[i + 1] | a.px[i + 2]) nz++; if (a.px[i] !== o.px[i] || a.px[i + 1] !== o.px[i + 1] || a.px[i + 2] !== o.px[i + 2]) dOther++; }
    const ha = await hex(a.px), hb = await hex(b.px);
    shots[k] = { size: `${a.w}x${a.h}`, sha: ha, repeat: ha === hb, nonBlack: nz, diffOtherT: dOther };
  }
  return { err: P.err, lights: P.lights, byType: P.byType, progs, programsAtReady: P.programsAtReady, models: P.models, memory: P.memory, stageInfo: P.stageInfo, amp7Shown: P.amp7Shown, shots, hidden: P.hidden, noRecompile: P.noRecompile };
};

const CASES = [
  { tag: '1280', ctx: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } },
  { tag: '393', ctx: { viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } },
];
const measured = {};
if (NO_BROWSER) info('(B) browser skipped (--no-browser)');
else {
  const PW = loadPlaywright();
  if (!PW) report(false, '(B) Playwright not found (node-checks / playwright-core)');
  else {
    const srv = await serve();
    const port = srv.address().port;
    const args = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'];
    const within = (ms, p, what) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${what}: no answer in ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(t)); };
    const lines = Object.fromEntries(CASES.map((c) => [c.tag, []]));
    const flush = () => { for (const k of Object.keys(lines)) { for (const l of lines[k]) console.log(l); lines[k] = []; } };
    setTimeout(() => { flush(); console.log('FAIL (B) watchdog: the browser cases did not finish in 310 s'); console.log('FAIL t640u-stage-one-source'); process.exit(1); }, 310000).unref();
    let browser = null;
    const runCase = async ({ tag, ctx: ctxOpts }) => {
      const rep = (ok, msg) => { if (!ok) fail = true; lines[tag].push(`${ok ? 'PASS' : 'FAIL'} ${msg}`); };
      const log = (msg) => lines[tag].push(`info ${msg}`);
      let ctx = null;
      try {
        ctx = await within(15000, browser.newContext(ctxOpts), 'newContext');
        await ctx.addInitScript(PROBE, { T_PIN: 1.25, T_OTHER: 2.5 });
        const page = await within(15000, ctx.newPage(), 'newPage');
        page.setDefaultTimeout(20000);
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await within(35000, page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 30000 }), 'goto');
        let ready = true;
        try { await within(240000, page.waitForFunction(() => !!(window.t640uStageProbe && window.t640uStageProbe.done), null, { timeout: 235000, polling: 500 }), 'boot-ready'); }
        catch (_) { ready = false; }
        rep(ready, `(B ${tag}) the guitar reached boot-ready ('zg:bootready' fired; measured inside it)`);
        if (!ready) return;
        const m = await within(60000, page.evaluate(COLLECT), 'collect');
        rep(!m.err, `(B ${tag}) probe ran without error${m.err ? ': ' + m.err : ''}`);
        if (m.err || !m.shots || !Object.keys(m.shots).length) return;
        measured[tag] = m;
        log(`(B ${tag}) amp shown at boot-ready: ${m.amp7Shown} (expected false)`);
        log(`(B ${tag}) lights ${JSON.stringify(m.byType)} (${m.lights.length}); programs ${m.progs.length} (BOOT.programsAtReady ${m.programsAtReady}); models ${JSON.stringify(m.models)}; memory ${JSON.stringify(m.memory)}; stage ${JSON.stringify(m.stageInfo)}; hidden for the shot ${m.hidden}`);
        for (const [k, s] of Object.entries(m.shots)) log(`(B ${tag}) shot ${k} ${s.size} at pinned grain t=1.25: sha256 ${s.sha.slice(0, 16)}, non-black px ${s.nonBlack}, px that differ at t=2.5: ${s.diffOtherT}`);
        for (const [k, s] of Object.entries(m.shots)) {
          rep(s.repeat, `(B ${tag}) shot ${k}: the same pinned render twice is identical (repeatable)`);
          rep(s.diffOtherT > 0 && s.nonBlack > 1000, `(B ${tag}) shot ${k}: the grain pin is live (t=2.5 differs in ${s.diffOtherT} px) and the stage is drawn (${s.nonBlack} non-black px)`);
        }
        rep(m.noRecompile.added === 0 && m.noRecompile.gone === 0 && m.noRecompile.matsMoved === 0 && m.noRecompile.mats > 0, `(B ${tag}) no recompile: the pinned renders added ${m.noRecompile.added} / removed ${m.noRecompile.gone} programs; ${m.noRecompile.matsMoved} of ${m.noRecompile.mats} boot-ready materials switched program`);
        rep(errors.length === 0, `(B ${tag}) no uncaught page errors (${errors.length}${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''})`);
        if (snap && !CAPTURE) {
          const s = snap.cases && snap.cases[tag];
          if (!s) { rep(false, `(B ${tag}) snapshot has this case`); return; }
          const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
          rep(eq(m.byType, s.byType), `(B ${tag}) light count + types == ${SNAP_REV}: ${JSON.stringify(m.byType)} vs ${JSON.stringify(s.byType)}`);
          const ld = m.lights.map((l, i) => (eq(l, s.lights[i]) ? null : i)).filter((i) => i !== null);
          rep(m.lights.length === s.lights.length && ld.length === 0, `(B ${tag}) every light (traversal order, type, colour, intensity, cone, shadow, position, target) == ${SNAP_REV} (${m.lights.length} vs ${s.lights.length}; ${ld.length} differ${ld.length ? ': #' + ld[0] + ' ' + JSON.stringify(m.lights[ld[0]]) + ' vs ' + JSON.stringify(s.lights[ld[0]]) : ''})`);
          const pAdd = m.progs.filter((p) => !s.progs.includes(p)), pGone = s.progs.filter((p) => !m.progs.includes(p));
          rep(eq(m.progs, s.progs) && m.programsAtReady === s.programsAtReady, `(B ${tag}) renderer.info.programs at boot-ready == ${SNAP_REV} (${m.progs.length} vs ${s.progs.length}; BOOT.programsAtReady ${m.programsAtReady} vs ${s.programsAtReady}; ${pAdd.length} new, ${pGone.length} missing${pAdd.length ? ', e.g. new ' + pAdd[0] : ''}${pGone.length ? ', missing ' + pGone[0] : ''})`);
          rep(eq(m.models, s.models), `(B ${tag}) model counts == ${SNAP_REV}: ${JSON.stringify(m.models)} vs ${JSON.stringify(s.models)}`);
          for (const k of Object.keys(s.shots)) rep(!!m.shots[k] && m.shots[k].size === s.shots[k].size && m.shots[k].sha === s.shots[k].sha, `(B ${tag}) pixels at pinned grain, pose ${k}: sha256 of the ${s.shots[k].size} RGBA read-back == ${SNAP_REV} (pixel diff 0) (${m.shots[k] ? m.shots[k].sha.slice(0, 16) : 'n/a'} vs ${s.shots[k].sha.slice(0, 16)})`);
          if (!eq(m.stageInfo, s.stageInfo)) log(`(B ${tag}) stage settings differ from ${SNAP_REV}: ${JSON.stringify(m.stageInfo)} vs ${JSON.stringify(s.stageInfo)}`);
        }
      } catch (e) { rep(false, `(B ${tag}) browser run: ${e.message.split('\n')[0]}`); }
      finally { if (ctx) await within(10000, ctx.close(), 'close').catch(() => { }); }
    };
    try {
      for (const exe of browserCandidates()) { try { browser = await PW.chromium.launch({ args, executablePath: exe }); break; } catch (_) { } }
      if (!browser) browser = await PW.chromium.launch({ args });
      await Promise.all(CASES.map(runCase));
    } catch (e) { report(false, '(B) browser launch: ' + e.message.split('\n')[0]); }
    finally {
      flush();
      try { if (browser) await within(15000, browser.close(), 'browser.close'); } catch (_) { }
      try { srv.closeAllConnections(); } catch (_) { }
      await new Promise((r) => srv.close(r));
    }
  }
}

if (CAPTURE) {
  const ok = CASES.every((c) => measured[c.tag]);
  report(ok, '(capture) every case measured');
  if (ok) {
    const out = { rev: SNAP_REV, capturedFrom: root, capturedAt: new Date().toISOString(), indexSha256: sha(fs.readFileSync(path.join(root, 'index.html'))), pinnedGrainT: 1.25, cases: {} };
    for (const c of CASES) { const m = measured[c.tag]; out.cases[c.tag] = { byType: m.byType, lights: m.lights, progs: m.progs, programsAtReady: m.programsAtReady, models: m.models, memory: m.memory, stageInfo: m.stageInfo, shots: Object.fromEntries(Object.entries(m.shots).map(([k, s]) => [k, { size: s.size, sha: s.sha, nonBlack: s.nonBlack }])) }; }
    fs.writeFileSync(path.resolve(CAPTURE), JSON.stringify(out, null, 1) + '\n');
    info('snapshot written: ' + path.resolve(CAPTURE));
  }
}
console.log(`${fail ? 'FAIL' : 'PASS'} t640u-stage-one-source`);
process.exit(fail ? 1 : 0);
