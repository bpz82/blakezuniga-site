// t470u-panel-steady (Blake ask t470u, desktop Chrome: "on desktop the panel needs to stay kinda in one spot like how the amp does,
// right now it moves around up and down left and right too much"). The Precious Memories panel lock (photo-tv.js photo-panel-lock)
// must be world-posed like the amp (layout/index.js applyAmp -> applyPose from stored numbers): its world position / quaternion /
// scale are baked ONCE from the reference home camera (layout.json yaw / pitch on dbg.homeOrbit) into a stored pose and then applied
// camera-free. No live-camera fallback, no per-frame follow: a pointer orbit, showYaw / showPitch change or the amp-walk camera can
// never move the lock.
// (1) photo-tv/panel-pose.js (pure): applyPanelWorldPose(lock, pose) sets the lock from the pose only; steadyPanel(state, lock,
//     liveCam, refReady, bake) never reads the live camera, does nothing until the reference is ready, bakes once, then only applies.
// (2) photo-tv.js source: refCam() has no `return c` live fallback, place() never copies a live camera onto the lock, and the
//     render / onBeforeRender hooks go through steadyPanel with a stored pose.
// Exits nonzero on fail. Runs: Node (no browser). Runtime < 1 s.
// Evidence (new check: FAIL before the fix, PASS after):
//   before fix (1d248ab): checks/logs/t470u-panel-steady-before.log -> FAIL (exit 1)
//   after fix:            checks/logs/t470u-panel-steady-after.log  -> PASS (exit 0)
// MEASUREMENT CHANGE (t640u step 5, Blake t640u/t667u, WEBSITE option A; every earlier assertion kept):
//   refCam's and place's logic now live in top-level exported photo-tv.js functions; mountPhotoTV keeps one-line callers:
//     const refCam = () => refCamPose(refC, dbg.homeOrbit, window, camera);
//     const place = makePanelPlace(dbg, poseState, lock, bakePanel, steadyPanel);
//   (2) now CALLS them through checks/lib.mjs importFrom (three stubbed, never added to the site):
//   (2a) refCamPose: orbit not ready -> null, reference camera untouched, live camera not read at all; ready -> returns the
//        reference camera (never the live one) posed from layout.json yaw / pitch (defaults 0.6 / 0.55) on the orbit centre and
//        radius, fov 38, near 2, far 2000, live camera read for .aspect only.
//   (2b) makePanelPlace with the real steadyPanel: no bake and lock hidden until orbit + layout are ready; a non-perspective
//        camera is ignored; first ready call bakes once; pointer-orbit / amp-walk cameras (which throw if their pose is read)
//        never move the lock and never re-bake.
//   (2c) source pins, updated for the thin-caller spelling (the old /const refCam = \(/ regex would now match nothing useful):
//        the two one-line callers above, refCamPose's body has no `return c` / `return cam` fallback, the place() body (now in
//        makePanelPlace) goes through steadyPanel, never copies c0 / camera onto the lock, no "Pivot follows the camera" path,
//        bakePanel's pose camera is `const c = refCam();`, and both onBeforeRender hooks + the renderer.render wrapper call place.
//   Optional argv[2] = site root (fixtures). Fail-before / pass-after: checks/logs/t470u-panel-steady-t640u-step5-{before,after}.log;
//   planted regressions: checks/logs/t640u-checks-lib-after.log.
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(here, '..'));
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };
console.log(`root ${root}`);

let lib = null;
try { lib = await import(new URL('./lib.mjs', import.meta.url).href); } catch (e) { report(false, `checks/lib.mjs not importable: ${e.message}`); }
if (!lib) { console.log('FAIL t470u-panel-steady'); process.exit(1); }
lib.stubDom();

// minimal vector / quaternion stubs (no THREE)
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; },
  copy(o) { this.x = o.x; this.y = o.y; this.z = o.z; return this; } });
const q4 = (x = 0, y = 0, z = 0, w = 1) => ({ x, y, z, w, set(a, b, c, d) { this.x = a; this.y = b; this.z = c; this.w = d; return this; },
  copy(o) { this.x = o.x; this.y = o.y; this.z = o.z; this.w = o.w; return this; } });
const mkLock = () => ({ position: v3(), quaternion: q4(), scale: v3(1, 1, 1), visible: true, updateMatrixWorld() {} });
const snap = (l) => JSON.stringify([l.position.x, l.position.y, l.position.z, l.quaternion.x, l.quaternion.y, l.quaternion.z, l.quaternion.w, l.scale.x, l.scale.y, l.scale.z]);
// a camera that throws if anything reads its pose
const trapCam = (tag) => new Proxy({ isPerspectiveCamera: true }, { get(t, k) { if (k === 'position' || k === 'quaternion' || k === 'matrixWorld') throw new Error(`live camera ${tag} read: ${String(k)}`); return t[k]; } });

// (1) pure helper
const helperPath = path.join(root, 'photo-tv/panel-pose.js');
let H = null;
if (!fs.existsSync(helperPath)) report(false, 'photo-tv/panel-pose.js (applyPanelWorldPose / steadyPanel) missing');
else {
  try { H = await lib.importFrom(helperPath, ['bakePanelPose', 'applyPanelWorldPose', 'steadyPanel']); } catch (e) { report(false, e.message); }
  report(!!H && typeof H.applyPanelWorldPose === 'function' && typeof H.steadyPanel === 'function' && typeof H.bakePanelPose === 'function', 'panel-pose.js exports bakePanelPose, applyPanelWorldPose, steadyPanel');
  if (H && typeof H.applyPanelWorldPose === 'function' && typeof H.steadyPanel === 'function' && typeof H.bakePanelPose === 'function') {
    const pose = { p: [12, 34, -560], q: [0.1, 0.2, 0.05, Math.sqrt(1 - 0.01 - 0.04 - 0.0025)], s: [480, 330, 1] };
    const a = mkLock(); H.applyPanelWorldPose(a, pose);
    report(snap(a) === JSON.stringify([...pose.p, ...pose.q, ...pose.s]), 'applyPanelWorldPose: lock = stored pose exactly');

    // steadyPanel: before the reference is ready it must not pose from the live camera
    const st = {}; const lk = mkLock(); let bakes = 0;
    const bake = () => { bakes++; lk.position.set(1, 2, 3); lk.quaternion.set(0, 0.6, 0, 0.8); lk.scale.set(400, 300, 1); };
    let threw = null;
    try { H.steadyPanel(st, lk, trapCam('A'), false, bake); } catch (e) { threw = e.message; }
    report(!threw && bakes === 0 && !st.pose, `steadyPanel, reference not ready: no live-camera pose, no bake (${threw || 'bakes ' + bakes})`);
    report(lk.visible === false, 'steadyPanel, reference not ready: lock hidden until baked');
    try { H.steadyPanel(st, lk, trapCam('B'), true, bake); } catch (e) { threw = e.message; }
    report(!threw && bakes === 1 && !!st.pose && lk.visible === true, `steadyPanel, reference ready: baked once (${threw || 'bakes ' + bakes})`);
    const baked = snap(lk);
    // two different live cameras (pointer orbit, amp-walk) and a reference that drops out: the lock never moves, no rebake
    for (const [tag, ready] of [['pointer-orbit', true], ['amp-walk', true], ['ref-lost', false]]) {
      lk.position.set(99, 99, 99); lk.quaternion.set(0, 0, 0, 1); lk.scale.set(1, 1, 1);   // something nudged it
      try { H.steadyPanel(st, lk, trapCam(tag), ready, bake); } catch (e) { threw = e.message; }
      report(!threw && bakes === 1 && snap(lk) === baked, `steadyPanel after bake, ${tag} camera: lock = baked pose, no rebake (${threw || 'bakes ' + bakes})`);
    }
  }
}

// (2) photo-tv.js: call the real functions
let P = null;
try { P = await lib.importFrom(path.join(root, 'photo-tv/photo-tv.js'), ['refCamPose', 'makePanelPlace']); } catch (e) { report(false, e.message); }
report(!!P, 'photo-tv.js exports refCamPose and makePanelPlace');

// a reference-camera stub that records what refCamPose did to it
const mkRef = () => ({ fov: 50, aspect: 1, near: 0.1, far: 1, position: v3(), looked: null, updated: 0,
  lookAt(x, y, z) { this.looked = [x, y, z]; }, updateMatrixWorld() { this.updated++; } });
// a live camera that records every read and throws if its pose is read
const recCam = (tag, aspect) => { const reads = []; const t = { isPerspectiveCamera: true, aspect };
  return { reads, cam: new Proxy(t, { get(o, k) { reads.push(String(k)); if (k === 'position' || k === 'quaternion' || k === 'matrixWorld') throw new Error(`live camera ${tag} read: ${String(k)}`); return o[k]; } }) }; };
const near = (a, b) => Math.abs(a - b) < 1e-9;

if (P && typeof P.refCamPose === 'function') {
  // (2a) not ready: null, no touch, no read
  for (const [tag, O] of [['no orbit', undefined], ['orbit ok false', { ok: false, R: 5, cx: 0, cy: 0, cz: 0 }], ['orbit R 0', { ok: true, R: 0, cx: 0, cy: 0, cz: 0 }]]) {
    const ref = mkRef(), before = JSON.stringify(ref), { reads, cam } = recCam(tag, 1.6);
    let r, threw = null; try { r = P.refCamPose(ref, O, { __homeLayout: { camera: { yaw: 1, pitch: 0.2 } } }, cam); } catch (e) { threw = e.message; }
    report(!threw && r === null && JSON.stringify(ref) === before && reads.length === 0, `refCamPose, ${tag}: null, reference untouched, live camera not read (${threw || 'returned ' + (r === null ? 'null' : typeof r) + ', reads ' + reads.join('/')})`);
  }
  // ready: reference camera posed from layout yaw / pitch on the orbit
  const O = { ok: true, R: 40, cx: 3, cy: 7, cz: -2 };
  for (const [tag, Lc, y, p] of [['layout yaw/pitch', { yaw: 1.1, pitch: 0.3 }, 1.1, 0.3], ['defaults', undefined, 0.6, 0.55]]) {
    const ref = mkRef(), { reads, cam } = recCam(tag, 1.6);
    let r, threw = null; try { r = P.refCamPose(ref, O, { __homeLayout: Lc ? { camera: Lc } : undefined }, cam); } catch (e) { threw = e.message; }
    const want = [O.cx + Math.sin(y) * Math.cos(p) * O.R, O.cy + Math.sin(p) * O.R, O.cz + Math.cos(y) * Math.cos(p) * O.R];
    report(!threw && r === ref && r !== cam, `refCamPose, ready (${tag}): returns the reference camera, never the live one (${threw || 'ok'})`);
    report(!!r && near(ref.position.x, want[0]) && near(ref.position.y, want[1]) && near(ref.position.z, want[2]) && JSON.stringify(ref.looked) === JSON.stringify([O.cx, O.cy, O.cz]) && ref.updated === 1,
      `refCamPose, ready (${tag}): position on the orbit from yaw ${y} / pitch ${p}, looks at the orbit centre (${[ref.position.x, ref.position.y, ref.position.z].map((v) => v.toFixed(3)).join(', ')})`);
    report(ref.fov === 38 && ref.aspect === 1.6 && ref.near === 2 && ref.far === 2000, `refCamPose, ready (${tag}): fov 38, live aspect, near 2, far 2000`);
    report(reads.every((k) => k === 'aspect') && reads.includes('aspect'), `refCamPose, ready (${tag}): live camera read for .aspect only (${reads.join('/')})`);
  }
}

if (P && typeof P.makePanelPlace === 'function' && H && typeof H.steadyPanel === 'function') {
  // (2b) the real place() with the real steadyPanel; bake poses the lock from a refCamPose reference camera only
  const KEYS = ['__homeLayoutFileOk', '__homeLayoutGaveUp', '__homeLayoutVer', '__layoutRuntime', '__amp7Home', '__homeLayout'];
  const setWin = (f) => { for (const k of KEYS) delete globalThis[k]; Object.assign(globalThis, f); };
  const dbg = { homeOrbit: { ok: false } };
  const poseState = { pose: null }, lock = mkLock(), ref = mkRef(), aspectCam = { aspect: 1.5 };
  let bakes = 0;
  const bakePanel = () => { bakes++; const c = P.refCamPose(ref, dbg.homeOrbit, globalThis, aspectCam); lock.position.copy(c.position); lock.quaternion.set(0, 0.6, 0, 0.8); lock.scale.set(500, 340, 1); };
  let place = null, threw = null;
  try { place = P.makePanelPlace(dbg, poseState, lock, bakePanel, H.steadyPanel); } catch (e) { threw = e.message; }
  report(typeof place === 'function', `makePanelPlace(...) returns place() (${threw || typeof place})`);
  if (typeof place === 'function') {
    const step = (tag, cam) => { try { place(null, null, cam); return null; } catch (e) { return e.message; } };
    setWin({ __homeLayoutFileOk: true, __homeLayoutVer: 1, __layoutRuntime: { ready: true }, __amp7Home: { done: true } });
    let e = step('orbit not ready', trapCam('boot'));
    report(!e && bakes === 0 && lock.visible === false && !poseState.pose, `place(), orbit not ready: no bake, lock hidden, live camera not read (${e || 'bakes ' + bakes})`);
    dbg.homeOrbit = { ok: true, R: 40, cx: 3, cy: 7, cz: -2 };
    setWin({ __homeLayoutFileOk: true, __homeLayoutVer: 1, __amp7Home: { done: true } });
    e = step('layout not settled', trapCam('boot2'));
    report(!e && bakes === 0 && lock.visible === false, `place(), layout runtime not ready: no bake, lock hidden (${e || 'bakes ' + bakes})`);
    setWin({ __homeLayoutFileOk: true, __homeLayoutVer: 1, __layoutRuntime: { ready: true }, __amp7Home: { done: true } });
    e = step('ortho', { isPerspectiveCamera: false, get position() { throw new Error('ortho camera read'); } });
    report(!e && bakes === 0, `place(), non-perspective camera: ignored (${e || 'bakes ' + bakes})`);
    e = step('home', trapCam('home'));
    report(!e && bakes === 1 && lock.visible === true && !!poseState.pose, `place(), orbit + layout ready: baked once from the reference camera (${e || 'bakes ' + bakes})`);
    const baked = snap(lock);
    report(near(lock.position.x, ref.position.x) && near(lock.position.y, ref.position.y) && near(lock.position.z, ref.position.z), 'place(): baked pose comes from the reference camera');
    for (const tag of ['pointer-orbit', 'amp-walk', 'showYaw']) {
      lock.position.set(99, 99, 99); lock.quaternion.set(0, 0, 0, 1); lock.scale.set(1, 1, 1);   // something nudged it
      e = step(tag, trapCam(tag));
      report(!e && bakes === 1 && snap(lock) === baked, `place() after bake, ${tag} camera: lock = baked pose, no rebake, live pose not read (${e || 'bakes ' + bakes})`);
    }
    setWin({});
  }
}

// (2c) photo-tv.js source pins (thin-caller spelling)
const src = fs.readFileSync(path.join(root, 'photo-tv/photo-tv.js'), 'utf8');
report(/\n    const refCam = \(\) => refCamPose\(refC, dbg\.homeOrbit, window, camera\);/.test(src), 'mountPhotoTV: refCam is the one-line caller refCamPose(refC, dbg.homeOrbit, window, camera)');
report(/\n    const place = makePanelPlace\(dbg, poseState, lock, bakePanel, steadyPanel\);/.test(src), 'mountPhotoTV: place is the one-line caller makePanelPlace(dbg, poseState, lock, bakePanel, steadyPanel)');
const rc = src.match(/\nexport function refCamPose\([\s\S]*?\n\}\n/);
report(!!rc, 'photo-tv.js: refCamPose() found');
if (rc) report(!/return (c|cam|camera)\s*;/.test(rc[0]), 'refCamPose(): no `return c` / live-camera fallback');
const pl = src.match(/const place = \([\s\S]*?\n    \};/);
report(!!pl, 'photo-tv.js: place() found');
if (pl) {
  const p = pl[0];
  report(/steadyPanel\(/.test(p), 'place(): goes through steadyPanel (stored world pose, camera-free apply)');
  // the lock may only be posed from the reference camera (refC), never from the live / hook camera (c0 / camera)
  report(!/lock\.(position|quaternion)\.copy\(\s*(c0|camera)\b/.test(p), 'place(): never copies the live camera onto the lock');
  const cDecl = p.match(/const c = ([^;]+);/);
  report(!cDecl || !/\bc0\b|\bcamera\b/.test(cDecl[1]) || /refCam\(\)/.test(cDecl[1]), `place(): pose camera is the reference camera (${cDecl ? cDecl[1] : 'n/a'})`);
  report(!/Pivot follows the camera/.test(p), 'place(): no per-frame "pivot follows the camera" path');
}
const bk = src.match(/const bakePanel = \(\) => \{\n\s*const c = ([^;]+);/);
report(!!bk && bk[1].trim() === 'refCam()', `bakePanel(): pose camera is \`const c = refCam();\` (${bk ? bk[1] : 'not found'})`);
report(/glow\.onBeforeRender = place; tv\.screen\.onBeforeRender = place;/.test(src) && /renderer\.render = \(s, c\) => \{ try \{ place\(renderer, s, c\); \}/.test(src), 'onBeforeRender hooks + renderer.render wrapper call place()');
console.log(fail ? 'FAIL t470u-panel-steady' : 'PASS t470u-panel-steady');
process.exit(fail ? 1 : 0);
