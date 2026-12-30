// t641u-amp-walk-tilt (Blake ask t641u: "the amp movement is still so weird. It's having difficulty walking on face dealing with
// the tilt of the amp"):
// protects amp13/amp-walk.js on the LEANING cabinet (amp.js AMP_TILT_DEG, rotation -TILT about x, like TILT_M): walking on every
// wall behaves like it does on the untilted cabinet.
//   (a) D / A move ALONG the face perpendicular to W (up/down-the-face share <= 0.05, stays on the face, goes to the camera-right
//       side) on front/back/left/right for look headings 0, +-45, +-90, +-135, 180 (before: D climbed/slid on the tilted
//       front/back walls: share 0.65-0.98);
//   (b) looking along the tilted front wall, holding D then A for 3 s crosses >= 0.3 of the width with |dv| <= 0.02, stays 'front';
//   (c) every face path: camera roll ~0, eye at EYE*3 (2.1 world) on a flat face, per-frame camera turn <= 0.15 rad, and with
//       constant input the walk direction (fwdLocal / rightLocal) never reverses between consecutive frames;
//   (d) a placed "up the face" look on back/left/right/front faces the wall (camera forward . -normal > 0.2; before: the back and
//       side walls faced OUT, the front was parallel to the wall);
//   (e) W climbs back/left/right/front -> top turn the view <= 1.7 rad in total (before: back->top swung ~3.6 rad), end on 'top';
//   (f) the 27 deg sloped top still walks W along the camera forward (ends on 'back'), and the handle step-up still works;
//   (g) the same (a)-(f) with the cabinet tilt set to 0 (parity).
// Runs the REAL amp13/amp.js (AMP_TILT_DEG, ampWalkBox) and the REAL amp13/amp-walk.js in Node with a stub handle (root scale 3,
// yaw 30 deg, tilted cabinet child) and no browser. 'three' is resolved via THREE_MODULE or
// /workspace/website/shared-tools/check-deps/node_modules/three/build/three.module.js (missing -> "ENV three not found", exit 2).
// Exits nonzero on fail. < 5 s.
// Evidence (FAIL before the fix on the tilt assertions a, b, d, e / PASS after):
//   before: checks/logs/t641u-amp-walk-tilt-before.log -> FAIL (exit 1)
//   after:  checks/logs/t641u-amp-walk-tilt-after.log  -> PASS (exit 0)
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THREE_PATH = process.env.THREE_MODULE || '/workspace/website/shared-tools/check-deps/node_modules/three/build/three.module.js';
if (!fs.existsSync(THREE_PATH)) { console.log('ENV three not found: ' + THREE_PATH); process.exit(2); }
const threeUrl = pathToFileURL(THREE_PATH).href;
const addons = pathToFileURL(path.resolve(path.dirname(THREE_PATH), '../../examples/jsm') + '/').href;
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, n) {
  if (s === 'three') return { url: ${JSON.stringify(threeUrl)}, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: ${JSON.stringify(addons)} + s.slice(13), shortCircuit: true };
  return n(s, c);
}`));

// stub DOM (amp-walk only touches these)
const noop = () => {};
const elStub = () => ({ id: '', style: {}, classList: { add: noop, remove: noop }, setAttribute: noop, appendChild: noop, addEventListener: noop, removeEventListener: noop, querySelector: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100 }), remove: noop, isConnected: true });
globalThis.window = { addEventListener: noop, removeEventListener: noop, matchMedia: () => ({ matches: false }) };
globalThis.matchMedia = window.matchMedia;
globalThis.document = { body: elStub(), getElementById: () => null, createElement: elStub, addEventListener: noop, removeEventListener: noop, activeElement: null, hidden: false };

const THREE = await import('three');
const amp = await import(pathToFileURL(path.join(root, 'amp13/amp.js')).href);
const { createAmpWalk } = await import(pathToFileURL(path.join(root, 'amp13/amp-walk.js')).href);
const box = amp.ampWalkBox();
const REAL_TILT = amp.AMP_TILT_DEG;
const TILT_Z = -4.27;   // amp.js rear pivot (only moves the whole amp up/down; the walk math doesn't use it)
const D2R = Math.PI / 180;

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; return c; };
const f = (x, n = 3) => (+x).toFixed(n);

function make(tiltDeg, yawDeg = 30) {
  const T = tiltDeg * D2R;
  const rootObj = new THREE.Object3D(); rootObj.scale.setScalar(3); rootObj.rotation.y = yawDeg * D2R; rootObj.position.set(5, 0, -3);
  const cab = new THREE.Object3D();
  cab.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -T);
  cab.position.set(0, -TILT_Z * Math.sin(T), TILT_Z * (1 - Math.cos(T)));
  rootObj.add(cab); rootObj.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(50, 390 / 844, 0.1, 1000);
  const part = new THREE.Object3D(); cab.add(part);
  part.userData.amp8HandleCollider = { centre: [0, (box.yMax + box.handle.topY) / 2, 0], half: [box.handle.halfX, (box.handle.topY - box.yMax) / 2, box.handle.halfZ] };
  const handle = { object3d: rootObj, cabinet: cab, handlePart: part, exploring: true, exit: noop };
  const w = createAmpWalk({ handle, camera, THREE, box });
  w.enter({}); handle.walk.place('top', 0.5, 0.5, 0);
  return { api: handle.walk, camera };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const onFace = (v, n) => { const k = dot(v, n); return [v[0] - n[0] * k, v[1] - n[1] * k, v[2] - n[2] * k]; };
const FACES = ['front', 'back', 'left', 'right'];
const HEADS = [0, 45, -45, 90, -90, 135, -135, 180];
const worstOf = (arr) => arr.reduce((m, x) => Math.max(m, x), 0);

function runAll(label, tiltDeg) {
  console.log(`--- ${label}: cabinet tilt ${f(tiltDeg, 2)} deg ---`);
  const { api, camera } = make(tiltDeg);
  const quat = camera.quaternion.clone();
  const turn = () => { const a = quat.angleTo(camera.quaternion); quat.copy(camera.quaternion); return a; };

  // (a) D / A strafe along the face
  { const shares = []; let offFace = 0, still = 0, wrongSide = 0, n = 0, dbgMin = 1;
    for (const face of FACES) for (const hd of HEADS) for (const [dir, sgn] of [['right', 1], ['left', -1]]) {
      api.place(face, 0.5, 0.45, hd * D2R);
      const r = api.debugMove(dir, 500);
      const nrm = r.start.normalLocal, g = onFace([0, 1, 0], nrm), gl = len(g) || 1, gu = g.map(x => x / gl);
      const l = len(r.disp) || 1;
      shares.push(Math.abs(dot(r.disp, gu)) / l); n++;
      if (r.face1 !== face) offFace++;
      if (r.moved < 0.3) still++;
      if (Math.abs(hd) !== 90 && sgn * dot(onFace(r.disp, nrm), r.start.camRightLocal) <= 0) wrongSide++;
      dbgMin = Math.min(dbgMin, r.dot);
    }
    ok(dbgMin >= 0.95, `(a) ${label} debugMove expected-direction dot min ${f(dbgMin)} (>= 0.95)`);
    const w = worstOf(shares);
    ok(w <= 0.05, `(a) ${label} D/A up/down-the-face share worst ${f(w)} over ${n} moves (<= 0.05)`);
    ok(offFace === 0 && still === 0, `(a) ${label} D/A stay on the face and move (left face ${offFace}, barely moved ${still})`);
    ok(wrongSide === 0, `(a) ${label} D goes to the camera-right side, A to the left (wrong-side moves ${wrongSide})`);
  }

  // (b) cross the front wall looking along it; 60 fps and 20 fps frames
  for (const stepMs of [1000 / 60, 50]) for (const hd of [90, -90]) {
    let s = api.place('front', 0.5, 0.5, hd * D2R);
    let good = true, msg = [];
    for (const dir of ['right', 'left']) {
      const u0 = s.u, v0 = s.v;
      const r = api.debugMove(dir, 3000, stepMs); s = r.end;
      const du = Math.abs(s.u - u0), dv = Math.abs(s.v - v0);
      msg.push(`${dir}: du ${f(du)} dv ${f(dv)} ${s.face}`);
      if (!(du >= 0.3 && dv <= 0.02 && s.face === 'front')) good = false;
    }
    ok(good, `(b) ${label} front wall heading ${hd} step ${f(stepMs, 1)} ms: ${msg.join(' | ')} (du >= 0.3, dv <= 0.02, front)`);
  }

  // (c) per-face paths: roll, eye height, camera turn per frame, no direction reversal
  { let maxRoll = 0, eyeMin = 1e9, eyeMax = 0, maxTurn = 0, reversals = 0, frames = 0, flat = 0;
    for (const face of ['front', 'back', 'left', 'right', 'top'])
      for (const hd of [0, 90, 180]) for (const dir of ['forward', 'right', 'left', 'back']) {
        let s = api.place(face, 0.5, 0.5, hd * D2R); turn();
        let pf = null, pr = null;
        for (let i = 0; i < 150; i++) {
          s = api.debugMove(dir, 1000 / 60).end; frames++;
          maxRoll = Math.max(maxRoll, Math.abs(s.roll));
          maxTurn = Math.max(maxTurn, turn());
          if (dot(s.upLocal, s.normalLocal) > 0.9999 && Math.max(...s.normalLocal.map(Math.abs)) > 0.9999 && s.hop === 0) { flat++; eyeMin = Math.min(eyeMin, s.eyeDist); eyeMax = Math.max(eyeMax, s.eyeDist); }
          if (pf && (dot(pf, s.fwdLocal) < 0 || dot(pr, s.rightLocal) < 0)) {
            if (reversals++ < 4) console.log(`  reversal: ${face} heading ${hd} ${dir} frame ${i} on ${s.face} n ${s.normalLocal} fwd ${pf} -> ${s.fwdLocal} right ${pr} -> ${s.rightLocal} pitch ${f(s.pitch)} gMem ${s.gMem}`);
          }
          pf = s.fwdLocal; pr = s.rightLocal;
        }
      }
    ok(maxRoll <= 1e-3, `(c) ${label} camera roll max ${maxRoll.toExponential(2)} rad over ${frames} frames (<= 1e-3)`);
    ok(flat > 100 && Math.abs(eyeMin / 2.1 - 1) <= 0.01 && Math.abs(eyeMax / 2.1 - 1) <= 0.01, `(c) ${label} eyeDist ${f(eyeMin)}..${f(eyeMax)} on ${flat} flat-face frames (2.1 +-1%)`);
    ok(maxTurn <= 0.1501, `(c) ${label} camera turn per frame max ${f(maxTurn, 4)} rad (<= 0.15)`);
    ok(reversals === 0, `(c) ${label} walk direction reversed between consecutive frames ${reversals} times`);
  }

  // (d) a placed look up the face faces the wall
  for (const face of ['back', 'left', 'right', 'front']) {
    const s = api.place(face, 0.5, 0.5, 0);
    const k = -dot(s.camFwdLocal, s.normalLocal);
    ok(k > 0.2, `(d) ${label} ${face}: placed up-the-face look, camera forward . -normal = ${f(k)} (> 0.2), pitch ${f(s.pitch)}`);
  }

  // (e) climb onto the top: total camera turn
  for (const stepMs of [1000 / 60, 50]) for (const face of ['back', 'left', 'right', 'front']) {
    let s = api.place(face, 0.5, 0.5, 0); turn();
    let tot = 0, n = 0;
    while (s.face !== 'top' && n++ < 600) { s = api.debugMove('forward', stepMs, stepMs).end; tot += turn(); }
    for (let i = 0; i < 40; i++) { api.debugMove('forward', stepMs, stepMs); tot += turn(); if (api.state().face !== 'top') break; }
    ok(s.face === 'top' && tot <= 1.7, `(e) ${label} ${face} -> top, step ${f(stepMs, 1)} ms: total camera turn ${f(tot)} rad (<= 1.7), face ${s.face}`);
  }

  // (f) top face + handle
  { let bad = 0, worst = 1, worstCam = 1;
    for (const hd of [0, 45, 90, 135, 180, -90]) for (const dir of ['forward', 'right']) {
      api.place('top', 0.5, 0.5, hd * D2R);
      const r = api.debugMove(dir, 250);
      const nrm = r.start.normalLocal, d = onFace(r.disp, nrm), dl = len(d) || 1;
      const cf = onFace(dir === 'forward' ? r.start.camFwdLocal : r.start.camRightLocal, nrm), cl = len(cf) || 1;
      const along = dot(d, cf) / (dl * cl);
      worstCam = Math.min(worstCam, along); worst = Math.min(worst, r.dot);
      if (r.face1 !== 'top' || r.moved < 0.3) bad++;
    }
    ok(bad === 0 && worst >= 0.95 && worstCam >= 0.9, `(f) ${label} top: W/D stay on top, move along the expected direction (debugMove dot min ${f(worst)}, along the camera axis min ${f(worstCam)})`);
    let s = api.place('top', 0.5, 0.5, 0), n = 0;
    while (s.face === 'top' && n++ < 600) s = api.debugMove('forward', 1000 / 60).end;
    const h = api.place('handle', 0.5, 0.5, 0);
    ok(s.face === 'back' && s.v > 0.9, `(f) ${label} top W ends on '${s.face}' (v ${f(s.v)}) walking toward the back`);
    ok(h.onHandle === true && h.lift > 0.05, `(f) ${label} place('handle'): onHandle ${h.onHandle}, lift ${f(h.lift)} in`);
  }
}

runAll('tilted', REAL_TILT);          // the real cabinet
runAll('tilt 0 parity (g)', 0);       // (g) the same assertions on the untilted cabinet

console.log(fails ? `FAIL t641u-amp-walk-tilt: ${fails} assertion(s) failed` : 'PASS t641u-amp-walk-tilt');
process.exit(fails ? 1 : 0);
