#!/usr/bin/env node
// t689u MEASUREMENT CHANGE (Blake t689u, 12:31 PM ET Dec 2 2026: "turn down the sensitivity 2 or 3 notches" -- the look-around, not the app row):
// GUITAR_ORBIT sensTouch / sensMouse 0.0048 / 0.0026 -> 0.00288 / 0.00156 (0.6x). Only the sensitivity number pins (and their products) move;
// every sign, dragK 1.2, 0.032 rad/s, delay 3, ease 2, damp 12, pitch -1.35..1.45 and every tolerance are unchanged. The executed f13fb07 reference keeps its verbatim fragment check (0); only its
// two SENS literals are swapped for the t689u values before execution (exact replace, asserted below), so (A) still compares every frame
// to 1e-12 with the same old operations. Earlier history kept below.
// | t640u-orbit-shared | t640u / t646u / t667u | the guitar's home orbit lives in shared/orbit.js and moves exactly like the old inline code | `node checks/t640u-orbit-shared.mjs [--root <dir>] [--no-browser]` (Node < 2 s; browser ~2-3 min) |
// t640u-orbit-shared (Blake t640u / t667u; module PLAN step 8: F2 the guitar orbit is inline code, H5 the home camera is copied).
// Protects: shared/orbit.js (GUITAR_ORBIT, HOME_CAMERA, orbitPosition, createOrbit) reproduces the OLD inline orbit maths of HEAD
// f13fb07 (index.html :2733-2738 boot pose, :2837 state, :2897 sensitivities, :2905-2909 lookBy, :2990 flip, :3025/:3028 setMode,
// :3124 damp, :3128 AMP9_SPIN, :3224-3228 spin / damp / camera position, :3288-3290 __dbg.orbit / showT / releaseOrbit; photo-tv.js
// :535-537 refCamPose; layout/title.js :134 fov 38; layout/camera.js :47 / :58 fallbacks). The old code is NOT re-typed here: each
// fragment below is a verbatim substring of `git show f13fb07:<file>` (checked in (0)) and is EXECUTED (new Function) as the
// reference, so the reference cannot drift with the new module.
//
// (0) every old fragment is found verbatim in f13fb07 (exactly once).
// (A) Node, fixed dt 1/60 s (and one seeded variable-dt run, dt in [0.001, 0.05] like DT_MAX): the new orbit, wired the way
//     index.html wires it (createOrbit({...GUITAR_ORBIT, radPerSec / easeS read live from a __amp9Spin stand-in}, HOME_CAMERA),
//     lookBy show branch -> drag(dx, dy, touch ? 'touch' : 'mouse'), tick -> step(dt, { paused: intro }), __dbg.orbit -> set + hold,
//     releaseOrbit -> release, setMode('show') -> wake + snap, flip -> wake) versus the executed old fragments. Every frame compares
//     yaw, pitch, showT, sYaw, sPitch and the camera position (old position line vs orbitPosition) to 1e-12. Scenarios:
//       idle 0-30 s; intro (paused) 2 s then idle; mouse drag +120 px in 12 moves (and back, and pitch into both clamps);
//       touch drag (same); pen (any non-mouse pointer = touch sensitivity, as `e.pointerType !== 'mouse'`); reduced motion (the old
//       home spin never read prefers-reduced-motion and index.html passes no `reduced`, so the series must equal the plain idle
//       series; the old fragments are checked to contain no reduced-motion read); hold / release the way layout/camera.js drives it
//       (homeRadPerSec 0 + __dbg.orbit every frame, then 'timer' release = rate restored + releaseOrbit(), and the 'user' path: a
//       drag during the hold); setMode('show') snap and flip wake mid-spin; variable dt.
//     Pointer mapping: drag(dx, dy, pt) for pt in mouse / touch / pen equals old lookBy(dx, dy, pt !== 'mouse').
//     H5: HOME_CAMERA = the old literals (fov / near / far from the boot line, yaw / pitch from BOOT_HOME); orbitPosition = the old
//     boot / tick / photo-tv refCamPose position formulas on a grid; __amp9Spin initial values = the old AMP9_SPIN literal.
//     Module contract (for step 12, not used by home): frame 'object' mirrors yaw (drag and spin), pitch null ignores dy, reduced
//     stops the spin but not the timer.
// (B) Self-test: drifted orbit modules (wrong yaw sign, mouse / touch sensitivities swapped, delayS 0, frame 'object' default,
//     damp 10, linear ease, release to t = 0) written to a temp dir with this tree's shared/math.js must each FAIL (A).
// (C) Browser (Playwright chromium, local static server on the root, page `/`, 1280x800): the step 0 method (t640u-capture.mjs on
//     branch t640u-step0: same launch flags, Math.random seed, request filter and settle = body[data-reveal=done] + an /amp13/ request
//     + 6 s network quiet; mouse +120 px in 12 moves of 10 px at the canvas centre; shift = column-luminance cross-correlation of the
//     middle half rows, maxDx 250, "reliable" = clear minimum inside the window and >= 10% better than no shift). Three changes, all
//     because the step 0 single shot was unreliable on HEAD f13fb07 itself (dx at the window edge in 3 of 3 runs; logs above):
//       - a net-zero warm-up drag (+3 / -3 px) first: the first pointerdown hides the on-screen hint and a drag ends layout/camera.js's
//         hold; both change the frame a lot and are not the orbit;
//       - the 12 moves are made as 4 parts of 3 moves, each part shot once the page is settled on PAGE time: __dbg.showT (an existing
//         read-only __dbg field, Decision 23; no new site global) in [0.5, 3) s after the drag reset it to 0 (damp 12 within e^-6;
//         the idle spin, showT > 3, not yet back), instead of a fixed 2.5 s wall wait at ~1 fps;
//       - gates: the whole 120 px drag (first vs last shot) has the snapshot's sign (-1) and is reliable (step 0's criterion), every
//         part reached the orbit, and every one of the 4 parts has the snapshot's sign (no 0, no +1).
//     Idle sign (two shots 8 s apart) is LOGGED only (step 0 SF-3: headless 1-4 fps, unreliable).
//
// Fails before (HEAD f13fb07 copy: shared/orbit.js missing): checks/logs/t640u-orbit-shared-before.log (exit 1).
// Passes after (t640u-build step 8):                         checks/logs/t640u-orbit-shared-after.log  (exit 0).
// Planted drifted modules: section (B) of both logs, plus checks/logs/t640u-orbit-shared-plants.log (a /tmp copy of the step-8 tree
// whose shared/orbit.js has the yaw sign flipped: (A) FAILs).
// The step 0 snapshot's a_guitarYawPitchFixedDt is the placeholder "pending Decision 23" (step 0 ran before that OK), so it is not
// used as a series; the old inlined formulae from f13fb07 are the reference.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const ai = argv.indexOf('--root');
const root = path.resolve(ai >= 0 ? argv[ai + 1] : path.join(HERE, '..'));
const NO_BROWSER = argv.includes('--no-browser');
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); return ok; };
const info = (msg) => console.log(`info ${msg}`);
console.log('root: ' + root);

// ---------- (0) the OLD code, verbatim from HEAD f13fb07 ----------
const OLD_REV = 'f13fb07';
const OLD = {
  INIT: { file: 'index.html', src: "let free = false, mode = 'walk', showYaw = 0.6, showPitch = 0.55, showT = 0, sYaw = 0.6, sPitch = 0.55;" },
  SENS: { file: 'index.html', src: 'const SENS_TOUCH = .0048, SENS_MOUSE = .0026;' },
  LOOK_S: { file: 'index.html', src: '  const s = touch ? SENS_TOUCH : SENS_MOUSE;\n  if (mode === \'walk\')' },
  LOOK_SHOW: { file: 'index.html', src: '  else { showYaw -= dx * s * 1.2; showPitch = Math.max(-1.35, Math.min(1.45, showPitch + dy * s * 1.2)); showT = 0; }' },
  FLIP: { file: 'index.html', src: '  if (on) { showT = 0; }' },
  MODE_T: { file: 'index.html', src: '  mode = m; free = false; showT = 0; releaseAll();' },
  MODE_SNAP: { file: 'index.html', src: "  if (m === 'show') { sYaw = showYaw; sPitch = showPitch; }" },
  DAMP: { file: 'index.html', src: 'const damp = (k, dt) => 1 - Math.exp(-k * dt);' },
  AMP9: { file: 'index.html', src: 'const AMP9_SPIN = window.__amp9Spin = { homeRadPerSec: 0.032, amp8RadPerSec: 0.08, easeS: 2 };' },
  SPIN: { file: 'index.html', src: "if (!document.body.classList.contains('zg-intro')) { showT += dt; if (showT > 3) { const u = Math.min(1, (showT - 3) / AMP9_SPIN.easeS); showYaw += dt * AMP9_SPIN.homeRadPerSec * u * u * (3 - 2 * u); } }" },
  SMOOTH: { file: 'index.html', src: 'sYaw += (showYaw - sYaw) * damp(12, dt); sPitch += (showPitch - sPitch) * damp(12, dt);' },
  POS: { file: 'index.html', src: 'camera.position.set(cx + Math.sin(sYaw) * Math.cos(sPitch) * R, bc.y + Math.sin(sPitch) * R, cz + Math.cos(sYaw) * Math.cos(sPitch) * R);' },
  BOOT_HOME: { file: 'index.html', src: 'const BOOT_HOME = { yaw: 0.6, pitch: 0.55 };' },
  BOOT_POS: { file: 'index.html', src: 'camera.position.set(cx + Math.sin(BOOT_HOME.yaw) * Math.cos(BOOT_HOME.pitch) * R, bc.y + Math.sin(BOOT_HOME.pitch) * R, cz + Math.cos(BOOT_HOME.yaw) * Math.cos(BOOT_HOME.pitch) * R);' },
  CAM_FOV: { file: 'index.html', src: 'camera.fov = 38; camera.near = 2; camera.far = 2000;', count: 2 },
  DBG_ORBIT: { file: 'index.html', src: '  orbit(yaw, pitch) { showYaw = sYaw = yaw; showPitch = sPitch = pitch; showT = -1e9; },' },
  DBG_SHOWT: { file: 'index.html', src: '  get showT() { return showT; },' },
  DBG_RELEASE: { file: 'index.html', src: '  releaseOrbit() { showT = 3; },' },
  REF_YP: { file: 'photo-tv/photo-tv.js', src: 'const y = Lc.yaw != null ? +Lc.yaw : 0.6, p = Lc.pitch != null ? +Lc.pitch : 0.55;' },
  REF_FOV: { file: 'photo-tv/photo-tv.js', src: 'refC.fov = 38; refC.aspect = cam.aspect; refC.near = 2; refC.far = 2000;' },
  REF_POS: { file: 'photo-tv/photo-tv.js', src: 'refC.position.set(O.cx + Math.sin(y) * Math.cos(p) * O.R, O.cy + Math.sin(p) * O.R, O.cz + Math.cos(y) * Math.cos(p) * O.R);' },
  TITLE_FK: { file: 'layout/title.js', src: 'Math.tan(cam.fov * Math.PI / 360) / Math.tan(38 * Math.PI / 360)' },
  CAMJS_SPIN: { file: 'layout/camera.js', src: 'S.spin0 = sp.homeRadPerSec > 0 ? sp.homeRadPerSec : 0.032;' },
  CAMJS_PITCH: { file: 'layout/camera.js', src: "d.orbit(c.yaw || 0, c.pitch != null ? c.pitch : 0.55);" },
};
{
  const missing = [];
  for (const [k, o] of Object.entries(OLD)) {
    let txt = null;
    try { txt = execFileSync('git', ['-C', path.join(HERE, '..'), 'show', `${OLD_REV}:${o.file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch (_) { }
    const n = txt == null ? -1 : txt.split(o.src).length - 1;
    if (n !== (o.count || 1)) missing.push(`${k} (${o.file}: ${n < 0 ? 'git show failed' : n + 'x'})`);
  }
  report(missing.length === 0, `(0) all ${Object.keys(OLD).length} old fragments found verbatim in ${OLD_REV} (${missing.length ? 'MISSING: ' + missing.join(', ') : 'each exactly as often as expected'})`);
  const spinText = OLD.SPIN.src + OLD.SMOOTH.src + OLD.LOOK_SHOW.src;
  report(!/reduc|prefers-reduced/i.test(spinText), '(0) the old home spin / damp / drag fragments read no reduced-motion setting (so the reduced-motion series = the plain series)');
}

// t689u MC: the executed reference uses the t689u sensitivities (exact swap of the two literals in the verbatim SENS fragment).
const SENS_T689U = OLD.SENS.src.replace('= .0048,', '= .00288,').replace('= .0026;', '= .00156;');
report(SENS_T689U === 'const SENS_TOUCH = .00288, SENS_MOUSE = .00156;', `(0) t689u: the executed SENS line is the f13fb07 fragment with only the two sensitivities swapped (${SENS_T689U})`);

// The OLD orbit, executed from the fragments above (lookBy's walk branch is replaced by `if (false) {}`: walker look is a
// different surface and not part of the orbit). env.intro drives document.body.classList.contains('zg-intro').
const makeOld = new Function('env', `
  const window = {}; const document = { body: { classList: { contains: (c) => c === 'zg-intro' && env.intro } } };
  ${OLD.DAMP.src}
  ${OLD.AMP9.src}
  ${OLD.INIT.src}
  ${SENS_T689U}
  const releaseAll = () => {};
  function lookBy(dx, dy, touch) {
${OLD.LOOK_S.src.replace("\n  if (mode === 'walk')", '')}
    if (false) {}
${OLD.LOOK_SHOW.src}
  }
  function tick(dt) { ${OLD.SPIN.src} ${OLD.SMOOTH.src} }
  function setModeShow() { let m = 'show';
${OLD.MODE_T.src}
${OLD.MODE_SNAP.src}
  }
  function flip(on) {
${OLD.FLIP.src}
  }
  const dbg = {
${OLD.DBG_ORBIT.src}
${OLD.DBG_SHOWT.src}
${OLD.DBG_RELEASE.src}
  };
  return { lookBy, tick, setModeShow, flip, dbg, spin: AMP9_SPIN, get s() { return { yaw: showYaw, pitch: showPitch, t: showT, sYaw, sPitch }; } };
`);
const oldPos = new Function('cx', 'cz', 'bc', 'R', 'sYaw', 'sPitch', `let out; const camera = { position: { set: (x, y, z) => { out = { x, y, z }; } } }; ${OLD.POS.src} return out;`);
const oldBootPos = new Function('cx', 'cz', 'bc', 'R', `let out; ${OLD.BOOT_HOME.src} const camera = { position: { set: (x, y, z) => { out = { x, y, z }; } } }; ${OLD.BOOT_POS.src} return out;`);
const oldRefPos = new Function('Lc', 'O', `let out; const refC = { position: { set: (x, y, z) => { out = { x, y, z }; } } }; ${OLD.REF_YP.src} ${OLD.REF_POS.src} return out;`);
const oldCamFov = new Function(`const camera = {}; ${OLD.CAM_FOV.src} const refC = {}, cam = { aspect: 1 }; ${OLD.REF_FOV.src} return { fov: camera.fov, near: camera.near, far: camera.far, rfov: refC.fov, rnear: refC.near, rfar: refC.far };`)();
const oldBootHome = new Function(`${OLD.BOOT_HOME.src} return BOOT_HOME;`)();
const oldAmp9 = new Function(`const window = {}; ${OLD.AMP9.src} return AMP9_SPIN;`)();

// ---------- the NEW orbit, wired the way index.html wires it ----------
function makeNew(M, env) {
  const spin = { homeRadPerSec: M.GUITAR_ORBIT.radPerSec, amp8RadPerSec: 0.08, easeS: M.GUITAR_ORBIT.easeS };   // index.html AMP9_SPIN
  const ORB = M.createOrbit({ ...M.GUITAR_ORBIT, get radPerSec() { return spin.homeRadPerSec; }, get easeS() { return spin.easeS; } }, M.HOME_CAMERA);
  return {
    lookBy: (dx, dy, touch) => ORB.drag(dx, dy, touch ? 'touch' : 'mouse'),
    drag: (dx, dy, pt) => ORB.drag(dx, dy, pt),
    tick: (dt) => ORB.step(dt, { paused: !!env.intro }),
    setModeShow: () => { ORB.wake(); ORB.snap(); },
    flip: (on) => { if (on) ORB.wake(); },
    dbg: { orbit(yaw, pitch) { ORB.set(yaw, pitch); ORB.hold(); }, get showT() { return ORB.t; }, releaseOrbit() { ORB.release(); } },
    spin, ORB,
    get s() { return { yaw: ORB.yaw, pitch: ORB.pitch, t: ORB.t, sYaw: ORB.sYaw, sPitch: ORB.sPitch }; },
  };
}

// scripted scenarios: a list of per-frame actions; both orbits get the same calls
const DT = 1 / 60;
const frames = (sec) => Math.round(sec / DT);
function scenario(name) {
  const S = [];   // each: { dt, intro?, pre?: (o) => void }
  const idle = (sec, extra = {}) => { for (let i = 0; i < frames(sec); i++) S.push({ dt: DT, ...extra }); };
  const drag = (n, dx, dy, touch, pt) => { for (let i = 0; i < n; i++) S.push({ dt: DT, pre: (o, isNew) => (pt && isNew ? o.drag(dx, dy, pt) : o.lookBy(dx, dy, pt ? pt !== 'mouse' : touch)) }); };
  switch (name) {
    case 'idle 0-30 s': idle(30); break;
    case 'intro 2 s (paused) then idle 30 s': idle(2, { intro: true }); idle(30); break;
    case 'mouse drag +120 px (12 x 10) after 6 s, back, pitch clamps': idle(6); drag(12, 10, -2, false); idle(3); drag(12, -10, 3, false); idle(2); drag(40, 3, 30, false); idle(1); drag(60, -2, -40, false); idle(10); break;
    case 'touch drag +120 px (12 x 10) after 6 s, back, pitch clamps': idle(6); drag(12, 10, -2, true); idle(3); drag(12, -10, 3, true); idle(2); drag(40, 3, 30, true); idle(1); drag(60, -2, -40, true); idle(10); break;
    case 'pen drag (non-mouse pointer -> touch sensitivity)': idle(6); drag(12, 10, 4, null, 'pen'); idle(4); drag(12, -7, -4, null, 'touch'); idle(2); drag(12, 9, 1, null, 'mouse'); idle(4); break;
    case 'reduced motion (home ignores it: same as idle)': idle(30); break;
    case 'hold / release (layout/camera.js timer + user)': {
      for (let i = 0; i < frames(4); i++) S.push({ dt: DT, pre: (o) => { o.spin.homeRadPerSec = 0; o.dbg.orbit(0.9, 0.4); } });
      S.push({ dt: DT, pre: (o) => { o.spin.homeRadPerSec = 0.032; o.dbg.releaseOrbit(); } });   // 'timer' release
      idle(10);
      for (let i = 0; i < frames(2); i++) S.push({ dt: DT, pre: (o) => { o.spin.homeRadPerSec = 0; o.dbg.orbit(-0.3, 0.7); } });
      drag(5, 8, 1, false);   // user drag during the hold: showT 0 -> layout/camera.js releases ('user', rate restored, no releaseOrbit)
      S.push({ dt: DT, pre: (o) => { o.spin.homeRadPerSec = 0.032; } });
      idle(10);
      break;
    }
    case "setMode('show') snap + flip wake mid-spin": idle(8); drag(6, 15, 5, false); S.push({ dt: DT, pre: (o) => o.setModeShow() }); idle(7); S.push({ dt: DT, pre: (o) => o.flip(true) }); idle(6); S.push({ dt: DT, pre: (o) => o.flip(false) }); idle(2); break;
    case 'variable dt (seeded, 0.001-0.05 s)': {
      let s = 0x2545f491; const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
      let t = 0; while (t < 30) { const dt = 0.001 + rnd() * 0.049; t += dt; S.push({ dt, pre: t > 10 && t < 10.2 ? (o) => o.lookBy(7, -3, false) : null }); }
      break;
    }
  }
  return S;
}
const SCEN = ['idle 0-30 s', 'intro 2 s (paused) then idle 30 s', 'mouse drag +120 px (12 x 10) after 6 s, back, pitch clamps', 'touch drag +120 px (12 x 10) after 6 s, back, pitch clamps',
  'pen drag (non-mouse pointer -> touch sensitivity)', 'reduced motion (home ignores it: same as idle)', 'hold / release (layout/camera.js timer + user)',
  "setMode('show') snap + flip wake mid-spin", 'variable dt (seeded, 0.001-0.05 s)'];

const TOL = 1e-12;
function compareModule(M) {
  const out = [];
  for (const name of SCEN) {
    const envO = { intro: false }, envN = { intro: false };
    const o = makeOld(envO), n = makeNew(M, envN);
    let maxD = 0, bad = null, nFrames = 0, endO = null;
    const R = 61.7, cx = 1.25, cz = 6.5, bc = { y: 3.75 };
    for (const f of scenario(name)) {
      envO.intro = envN.intro = !!f.intro;
      if (f.pre) { f.pre(o, false); f.pre(n, true); }
      o.tick(f.dt); n.tick(f.dt); nFrames++;
      const a = o.s, b = n.s;
      const pa = oldPos(cx, cz, bc, R, a.sYaw, a.sPitch), pb = M.orbitPosition({ x: cx, y: bc.y, z: cz }, b.sYaw, b.sPitch, R);
      const d = Math.max(Math.abs(a.yaw - b.yaw), Math.abs(a.pitch - b.pitch), Math.abs(a.t - b.t), Math.abs(a.sYaw - b.sYaw), Math.abs(a.sPitch - b.sPitch),
        Math.abs(pa.x - pb.x), Math.abs(pa.y - pb.y), Math.abs(pa.z - pb.z), Math.abs(o.dbg.showT - n.dbg.showT));
      if (!(d <= TOL) && !bad) bad = `frame ${nFrames}: old ${JSON.stringify(a)} new ${JSON.stringify(b)}`;
      if (d > maxD || Number.isNaN(d)) maxD = Number.isNaN(d) ? NaN : d;
      endO = a;
    }
    out.push({ name, frames: nFrames, maxD, bad, end: endO });
  }
  // pointer mapping: drag(dx, dy, pt) == old lookBy(dx, dy, pt !== 'mouse') for each pointer type
  for (const pt of ['mouse', 'touch', 'pen']) {
    const o = makeOld({ intro: false }), n = makeNew(M, { intro: false });
    o.lookBy(37, -11, pt !== 'mouse'); n.drag(37, -11, pt);
    const a = o.s, b = n.s, d = Math.max(Math.abs(a.yaw - b.yaw), Math.abs(a.pitch - b.pitch), Math.abs(a.t - b.t));
    out.push({ name: `pointer '${pt}' -> old lookBy touch=${pt !== 'mouse'}`, frames: 1, maxD: d, bad: d <= TOL ? null : `old ${JSON.stringify(a)} new ${JSON.stringify(b)}` });
  }
  // H5 constants and positions
  {
    const H = M.HOME_CAMERA, bad = [];
    if (H.fov !== oldCamFov.fov || H.near !== oldCamFov.near || H.far !== oldCamFov.far) bad.push(`HOME_CAMERA fov/near/far ${H.fov}/${H.near}/${H.far} vs old ${oldCamFov.fov}/${oldCamFov.near}/${oldCamFov.far}`);
    if (H.fov !== oldCamFov.rfov || H.near !== oldCamFov.rnear || H.far !== oldCamFov.rfar) bad.push('HOME_CAMERA vs old refCamPose fov/near/far');
    if (H.yaw !== oldBootHome.yaw || H.pitch !== oldBootHome.pitch) bad.push(`HOME_CAMERA yaw/pitch ${H.yaw}/${H.pitch} vs old BOOT_HOME ${oldBootHome.yaw}/${oldBootHome.pitch}`);
    const sp = makeNew(M, {}).spin;
    if (sp.homeRadPerSec !== oldAmp9.homeRadPerSec || sp.easeS !== oldAmp9.easeS) bad.push(`__amp9Spin init ${sp.homeRadPerSec}/${sp.easeS} vs old ${oldAmp9.homeRadPerSec}/${oldAmp9.easeS}`);
    let pd = 0;
    for (const R of [12.5, 61.7, 140]) for (const cx of [-3, 0, 2.25]) for (const cz of [0, 6, 9.5]) {
      const bc = { y: 3.75 }, c = { x: cx, y: bc.y, z: cz };
      const ob = oldBootPos(cx, cz, bc, R), nb = M.orbitPosition(c, H.yaw, H.pitch, R);
      pd = Math.max(pd, Math.abs(ob.x - nb.x), Math.abs(ob.y - nb.y), Math.abs(ob.z - nb.z));
      for (const [y, p] of [[0.6, 0.55], [-2.1, 1.3], [3.3, -1.2]]) {
        const O = { cx, cy: bc.y, cz, R };
        for (const Lc of [{}, { yaw: y, pitch: p }]) {
          const orr = oldRefPos(Lc, O), yy = Lc.yaw != null ? +Lc.yaw : H.yaw, pp = Lc.pitch != null ? +Lc.pitch : H.pitch, nr = M.orbitPosition({ x: O.cx, y: O.cy, z: O.cz }, yy, pp, O.R);
          pd = Math.max(pd, Math.abs(orr.x - nr.x), Math.abs(orr.y - nr.y), Math.abs(orr.z - nr.z));
        }
      }
    }
    if (!(pd <= TOL)) bad.push(`orbitPosition vs old boot / refCamPose formulas: max diff ${pd}`);
    out.push({ name: 'H5 HOME_CAMERA / orbitPosition / __amp9Spin init vs old literals and formulas', frames: 0, maxD: pd, bad: bad.length ? bad.join('; ') : null });
  }
  return out;
}

const orbitFile = path.join(root, 'shared/orbit.js'), mathFile = path.join(root, 'shared/math.js');
const orbitSrc = fs.existsSync(orbitFile) ? fs.readFileSync(orbitFile, 'utf8') : null;
report(orbitSrc != null, `(A) shared/orbit.js exists under the root (${orbitFile})`);
let M = null;
if (orbitSrc != null) {
  try { M = await import(pathToFileURL(orbitFile).href); } catch (e) { report(false, `(A) shared/orbit.js imports in Node (pure: no DOM, no THREE): ${e.message}`); }
}
if (M) {
  const need = ['GUITAR_ORBIT', 'HOME_CAMERA', 'orbitPosition', 'createOrbit'].filter((k) => !(k in M));
  report(need.length === 0, `(A) shared/orbit.js exports GUITAR_ORBIT, HOME_CAMERA, orbitPosition, createOrbit${need.length ? ' (missing ' + need.join(', ') + ')' : ''}`);
  report(!/\bdocument\b|\bwindow\b|from\s+['"]three/.test(orbitSrc.replace(/\/\/.*$/gm, '')), '(A) shared/orbit.js is pure maths (no document / window / three import outside comments)');
  const G = M.GUITAR_ORBIT;
  report(!!G && Object.isFrozen(G) && JSON.stringify(G) === JSON.stringify({ radPerSec: .032, delayS: 3, easeS: 2, sensTouch: .00288, sensMouse: .00156, dragK: 1.2, damp: 12, pitch: { min: -1.35, max: 1.45 }, frame: 'camera' }),
    `(A) GUITAR_ORBIT is frozen and equals the PLAN contract (${JSON.stringify(G)})`);
  report(!!M.HOME_CAMERA && Object.isFrozen(M.HOME_CAMERA) && JSON.stringify(M.HOME_CAMERA) === JSON.stringify({ fov: 38, near: 2, far: 2000, yaw: 0.6, pitch: 0.55 }), `(A) HOME_CAMERA is frozen and equals the PLAN contract (${JSON.stringify(M.HOME_CAMERA)})`);
  if (need.length === 0) {
    for (const r of compareModule(M)) report(!r.bad, `(A) ${r.name}: ${r.frames} frame(s), max |old - new| ${r.maxD}${r.end ? `; end yaw ${r.end.yaw.toFixed(6)} pitch ${r.end.pitch.toFixed(6)} showT ${r.end.t.toFixed(3)}` : ''}${r.bad ? ' -- first mismatch ' + r.bad : ''}`);
    // module contract for step 12 (home does not use these options)
    {
      const o = M.createOrbit({ ...G, frame: 'object' }, { yaw: 0.6, pitch: 0.55 }), c = M.createOrbit(G, { yaw: 0.6, pitch: 0.55 });
      o.drag(10, 4, 'mouse'); c.drag(10, 4, 'mouse');
      const dragOk = Math.abs((o.yaw - 0.6) + (c.yaw - 0.6)) < 1e-12 && o.pitch === c.pitch;
      const o2 = M.createOrbit({ ...G, frame: 'object' }, { yaw: 0, pitch: 0 }), c2 = M.createOrbit(G, { yaw: 0, pitch: 0 });
      for (let i = 0; i < 600; i++) { o2.step(DT); c2.step(DT); }
      const spinOk = c2.yaw > 0 && Math.abs(o2.yaw + c2.yaw) < 1e-12;
      const p0 = M.createOrbit({ ...G, pitch: null }, { yaw: 0.2, pitch: 0.3 }); p0.drag(5, 50, 'touch');
      const r = M.createOrbit(G, { yaw: 0.2, pitch: 0.3 }); for (let i = 0; i < 600; i++) r.step(DT, { reduced: true });
      report(dragOk && spinOk && p0.pitch === 0.3 && p0.yaw !== 0.2 && r.yaw === 0.2 && r.t > 9.9,
        `(A) contract for step 12: frame 'object' mirrors drag (${dragOk}) and spin (${spinOk}) yaw; pitch null ignores dy (pitch ${p0.pitch}); reduced: no spin, timer runs (yaw ${r.yaw}, t ${r.t.toFixed(2)})`);
    }
  }
  // (B) drift self-test
  if (need.length === 0 && fs.existsSync(mathFile)) {
    const DRIFT = [
      ['wrong yaw sign (drag)', (s) => s.replace('yaw -= sign() * dx * s * cfg.dragK;', 'yaw += sign() * dx * s * cfg.dragK;')],
      ['mouse / touch sensitivities swapped', (s) => s.replace("pointerType === 'mouse' ? cfg.sensMouse : cfg.sensTouch", "pointerType === 'mouse' ? cfg.sensTouch : cfg.sensMouse")],
      ['delayS 0', (s) => s.replace('delayS: 3,', 'delayS: 0,')],
      ["frame 'object' by default (spin and drag reversed)", (s) => s.replace("frame: 'camera' });", "frame: 'object' });")],
      ['damp 10 instead of 12', (s) => s.replace('dragK: 1.2, damp: 12,', 'dragK: 1.2, damp: 10,')],
      ['linear ease-in instead of smoothstep', (s) => s.replace('cfg.radPerSec * u * u * (3 - 2 * u)', 'cfg.radPerSec * u')],
      ['release() restarts the delay (t = 0)', (s) => s.replace('release() { t = cfg.delayS; },', 'release() { t = 0; },')],
    ];
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't640u-orbit-drift-'));
    try {
      fs.copyFileSync(mathFile, path.join(tmp, 'math.js'));
      let k = 0;
      for (const [name, edit] of DRIFT) {
        const d = edit(orbitSrc);
        if (d === orbitSrc) { report(false, `(B) drift "${name}": the plant did not apply (stale self-test)`); continue; }
        const f = path.join(tmp, `orbit-drift-${++k}.js`); fs.writeFileSync(f, d);
        let D = null; try { D = await import(pathToFileURL(f).href); } catch (e) { report(false, `(B) drift "${name}": import failed ${e.message}`); continue; }
        const res = compareModule(D).filter((r) => r.bad);
        report(res.length > 0, `(B) drift "${name}" is caught by (A): ${res.length} failing comparison(s)${res.length ? ', e.g. ' + res[0].name : ''}`);
      }
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }   // this check's own mkdtemp dir only
  }
}

// ---------- (C) browser: drag-right screen-shift sign on the real page ----------
const SNAP = { dragRight120pxSign: -1, source: 'checks/baselines/t640u-before-42c407f.json c_screenShift.dragRight120px (branch t640u-step0; sign -1, reliable)' };
{
  const f = '/workspace/website/t640u-step0/checks/baselines/t640u-before-42c407f.json';
  try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); info(`(C) step 0 snapshot on disk: dragRight120px sign ${j.c_screenShift.dragRight120px.sign} reliable ${j.c_screenShift.dragRight120px.reliable}; idle sign ${j.c_screenShift.idle.sign} reliable ${j.c_screenShift.idle.reliable} (pinned here: ${SNAP.dragRight120pxSign})`); }
  catch (_) { info(`(C) step 0 snapshot file not on disk here; using the pinned sign ${SNAP.dragRight120pxSign} (${SNAP.source})`); }
}
// PNG decode + horizontal shift: the step 0 method (t640u-capture.mjs decodePNG / shiftX), unchanged
function decodePNG(buf) {
  let p = 8, w, h, ct; const idat = [];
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
  if (err0 <= best.err + 1e-6) best = { dx: 0, err: err0 };
  let diff = 0; for (let i = 0; i < A.px.length; i++) diff += Math.abs(A.px[i] - B.px[i]);
  const reliable = Math.abs(best.dx) < maxDx && best.err <= 0.9 * err0;
  return { dx: best.dx, sign: Math.sign(best.dx), reliable, maxDx, errAtBest: +best.err.toFixed(2), errAtZero: +err0.toFixed(2), meanPixelDiff: +(diff / A.px.length).toFixed(3) };
}
const loadPlaywright = () => {
  for (const base of ['/workspace/website/shared-tools/node-checks/', root + '/', process.cwd() + '/']) {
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

if (NO_BROWSER) info('(C) browser skipped (--no-browser)');
else {
  const PW = loadPlaywright();
  if (!PW) report(false, '(C) Playwright not found (node-checks / playwright-core)');
  else {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const fp = path.join(root, p);
      if (!fp.startsWith(root) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(fp)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const ORIGIN = `http://127.0.0.1:${server.address().port}`;
    const watchdog = setTimeout(() => { console.log('FAIL (C) watchdog: the browser part did not finish in 1500 s'); console.log('FAIL t640u-orbit-shared'); console.log('exit 1'); process.exit(1); }, 1500000);
    watchdog.unref();
    let browser = null;
    try {
      browser = await PW.chromium.launch({ executablePath: chromePath(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await ctx.addInitScript(SEED_RANDOM);
      const page = await ctx.newPage();
      const reqs = [], errs = [];
      const KEEP = /\.(jpe?g|png|webp|gif|svg|json|m?js)(\?|$)/i;   // step 0's request filter (t640u-capture.mjs KEEP + resource types)
      page.on('request', (r) => { if (KEEP.test(r.url()) || ['image', 'script', 'fetch', 'xhr'].includes(r.resourceType())) reqs.push(r.url()); });
      page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
      await page.goto(ORIGIN + '/', { waitUntil: 'load', timeout: 60000 });
      const start = Date.now(); let last = reqs.length, lastChange = Date.now(), settled = false, done = false;
      while (Date.now() - start < 180000) {
        await page.waitForTimeout(1000);
        if (reqs.length !== last) { last = reqs.length; lastChange = Date.now(); }
        done = await page.evaluate(() => document.body.dataset.reveal === 'done').catch(() => false);
        if (done && reqs.some((u) => u.includes('/amp13/')) && Date.now() - lastChange > 6000) { settled = true; break; }
      }
      report(settled, `(C) page / settled (reveal done + amp13 requested + 6 s network quiet) in ${Math.round((Date.now() - start) / 1000)} s`);
      if (!settled) info(`(C) not settled: reveal done ${done}, amp13 requested ${reqs.some((u) => u.includes('/amp13/'))}, ${reqs.length} requests, last change ${Math.round((Date.now() - lastChange) / 1000)} s ago, last 3: ${reqs.slice(-3).map((u) => u.replace(ORIGIN, '')).join(' ')}`);
      const peek = () => page.evaluate(() => ({ mode: document.body.dataset.mode, showT: window.__dbg && typeof window.__dbg.showT === 'number' ? +window.__dbg.showT.toFixed(3) : null }));
      const a = await page.screenshot(); await page.waitForTimeout(8000); const b = await page.screenshot();
      const idle = shiftX(a, b);
      info(`(C) idle (8 s apart, NOT gated: step 0 SF-3): dx ${idle.dx} sign ${idle.sign} reliable ${idle.reliable} (errAtBest ${idle.errAtBest}, errAtZero ${idle.errAtZero}, meanPixelDiff ${idle.meanPixelDiff})`);
      const W = 1280, H = 800;
      // Drag right 120 px in 12 mouse moves of 10 px, as step 0, but in 4 parts of 3 moves (30 px) with a settled shot after each part.
      // Each part is waited on PAGE time, not wall time (headless runs at ~1 fps): the drag sets showT = 0; at showT >= 0.5 s the
      // damp-12 view angles are within e^-6 of the target and the idle spin (showT > 3) has not restarted, so the shot is settled.
      // warm-up: a net-zero drag (+3 px then -3 px: yaw returns to where it was). The first pointerdown hides the on-screen hint
      // (index.html view pointerdown -> hideHint()) and a drag ends layout/camera.js's hold ('user' release) if its 17 s timer has not
      // yet; both change the frame a lot and would otherwise land in the first part's shot pair (seen in 2 of 4 runs as dx -250).
      const warm0 = await peek();
      await page.mouse.move(W / 2, H / 2); await page.mouse.down(); await page.mouse.move(W / 2 + 3, H / 2); await page.waitForTimeout(16);
      await page.mouse.move(W / 2, H / 2); await page.mouse.up();
      { const t0 = Date.now(); while (Date.now() - t0 < 240000) { const s = (await peek()).showT; if (s != null && s >= 0.5 && s < 3) break; await page.waitForTimeout(200); } }
      await page.waitForTimeout(2500);
      const before = await peek();
      info(`(C) warm-up net-zero drag: showT ${warm0.showT} -> ${before.showT} (layout hold ${warm0.showT != null && warm0.showT < -1e8 ? 'was on, released by the drag' : 'already released'})`);
      const shots = [await page.screenshot()], parts = [];
      let x = W / 2, ok = true;
      for (let k = 0; k < 4; k++) {
        await page.mouse.move(x, H / 2); await page.mouse.down();
        for (let i = 0; i < 3; i++) { x += 10; await page.mouse.move(x, H / 2); await page.waitForTimeout(16); }
        await page.mouse.up();
        const t0 = Date.now(); let st = null;
        while (Date.now() - t0 < 240000) { st = (await peek()).showT; if (st != null && st >= 0.5 && st < 3) break; await page.waitForTimeout(200); }
        shots.push(await page.screenshot());
        const r = shiftX(shots[k], shots[k + 1], 250);
        const reached = st != null && st >= 0.5 && st < 3;
        if (!reached) ok = false;
        parts.push({ ...r, showT: st, ms: Date.now() - t0 });
        info(`(C) drag part ${k + 1}/4 (+30 px, 3 moves): shot at showT ${st} (${Date.now() - t0} ms after mouse up); dx ${r.dx} sign ${r.sign} reliable ${r.reliable} (errAtBest ${r.errAtBest}, errAtZero ${r.errAtZero}, meanPixelDiff ${r.meanPixelDiff})`);
      }
      const after = await peek();
      info(`(C) __dbg read-only (Decision 23): before the drag mode ${before.mode} showT ${before.showT}; after mode ${after.mode} showT ${after.showT}`);
      report(ok, '(C) every drag part reached the orbit (showT restarted from 0; each shot taken at showT in [0.5, 3): settled, spin not yet back)');
      const whole = shiftX(shots[0], shots[4], 250);
      report(whole.reliable && whole.sign === SNAP.dragRight120pxSign, `(C) drag right 120 px (mouse, 12 moves in 4 parts), step 0 measure (maxDx 250): dx ${whole.dx} sign ${whole.sign} reliable ${whole.reliable} (errAtBest ${whole.errAtBest}, errAtZero ${whole.errAtZero}, meanPixelDiff ${whole.meanPixelDiff}); step 0 snapshot sign ${SNAP.dragRight120pxSign}`);
      const same = parts.filter((p) => p.sign === SNAP.dragRight120pxSign);
      report(same.length === 4, `(C) each 30 px part shifts the same way: signs ${JSON.stringify(parts.map((p) => p.sign))} (dx ${JSON.stringify(parts.map((p) => p.dx))}, reliable ${JSON.stringify(parts.map((p) => p.reliable))}); no part without a shift (0) or reversed (+1)`);
      report(errs.length === 0, `(C) no uncaught page errors (${errs.length}${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''})`);
      await ctx.close();
    } catch (e) { report(false, '(C) browser run: ' + String(e.message).split('\n')[0]); }
    finally {
      try { if (browser) await browser.close(); } catch (_) { }
      try { server.closeAllConnections(); } catch (_) { }
      await new Promise((r) => server.close(r));
    }
  }
}

console.log(`${fail ? 'FAIL' : 'PASS'} t640u-orbit-shared`);
console.log(`exit ${fail ? 1 : 0}`);
process.exit(fail ? 1 : 0);
