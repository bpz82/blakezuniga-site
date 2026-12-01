// | t640u-checks-lib | t640u / t667u | checks/lib.mjs (H14/H15, PLAN step 5) and the checks converted to call site functions | `node checks/t640u-checks-lib.mjs [root]` (Node, ~3 s) |
// Gating check for t640u step 5 (WEBSITE option A under Blake t667u). Node only, no browser, no network.
// (0) <root>/checks/lib.mjs exists and exports stubDom + importFrom; importFrom loads photo-tv/photo-tv.js in Node with the bare
//     'three' / 'three/addons/...' imports stubbed (three is not added to the site: no node_modules/three, no package.json dep);
//     no site file (outside checks/) imports checks/lib.mjs.
// (1) the converted checks (t470u-panel-steady, t457u-sign-centered) load lib.mjs and call importFrom, and PASS on <root>.
// (2) lib missing: the two checks copied into a temp checks/ dir WITHOUT lib.mjs exit 1 and say lib.mjs is not importable.
// (3) planted regressions: a temp copy of <root> (photo-tv/, shared/, layout.json, the two checks + lib.mjs) with ONE mutation
//     per fixture; each converted check must exit 1 AND print the FAIL line of the assertion that fixture targets. One fixture per
//     behavioural assertion (listed below). A plant whose target text is not found exactly once FAILS this check (stale fixture).
//     An unmutated control copy must PASS (so a FAIL is the plant, not the copy).
// The temp copy lives in os.tmpdir() (mkdtemp) and is removed by this check when it ends; nothing in <root> is written.
// Fail-before (49f05bd snapshot, no lib.mjs): checks/logs/t640u-checks-lib-before.log; pass-after: checks/logs/t640u-checks-lib-after.log.
// Exits nonzero on fail.
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(here, '..'));
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };
console.log(`root ${root}`);
const CHECKS = ['t470u-panel-steady', 't457u-sign-centered'];
const libFile = path.join(root, 'checks/lib.mjs');

// (0) lib
let lib = null;
if (!fs.existsSync(libFile)) report(false, 'checks/lib.mjs missing');
else {
  try { lib = await import(pathToFileURL(libFile).href); } catch (e) { report(false, `checks/lib.mjs not importable: ${e.message}`); }
  if (lib) {
    report(typeof lib.stubDom === 'function' && typeof lib.importFrom === 'function', 'checks/lib.mjs exports stubDom and importFrom');
    if (typeof lib.stubDom === 'function' && typeof lib.importFrom === 'function') {
      lib.stubDom();
      let threw = null, got = null;
      try { got = await lib.importFrom(path.join(root, 'photo-tv/photo-tv.js'), ['signTextures', 'refCamPose', 'makePanelPlace', 'mountPhotoTV']); } catch (e) { threw = e.message; }
      report(!threw && !!got, `importFrom loads photo-tv.js in Node ('three' + addons stubbed): ${threw || Object.keys(got).join(', ')}`);
      let miss = null; try { await lib.importFrom(path.join(root, 'photo-tv/photo-tv.js'), ['noSuchExport']); } catch (e) { miss = e.message; }
      report(!!miss && /noSuchExport/.test(miss), `importFrom throws on a missing export (${miss || 'no throw'})`);
    }
  }
}
report(!fs.existsSync(path.join(root, 'node_modules/three')), 'three not installed into the site (no node_modules/three)');
{
  const pj = path.join(root, 'package.json');
  const dep = fs.existsSync(pj) && /"three"\s*:/.test(fs.readFileSync(pj, 'utf8'));
  report(!dep, 'three not added as a package.json dependency');
}
{
  const hits = [];
  const walk = (d, top) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || (top && e.name === 'checks')) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, false); else if (/\.(m?js|cjs|html)$/.test(e.name) && /checks\/lib\.mjs|from\s+['"][^'"]*\/lib\.mjs['"]/.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(root, p));
  } };
  walk(root, true);
  report(hits.length === 0, `no site file imports checks/lib.mjs (never shipped)${hits.length ? ': ' + hits.join(', ') : ''}`);
}

const run = (file, args, cwd) => {
  const r = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', timeout: 60000, cwd });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') + (r.error ? '\nENV ' + r.error.message : '') };
};

// (1) converted + PASS on root
for (const id of CHECKS) {
  const f = path.join(root, 'checks', id + '.mjs');
  const s = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  report(/new URL\('\.\/lib\.mjs', import\.meta\.url\)/.test(s) && /lib\.importFrom\(/.test(s), `${id} loads checks/lib.mjs and calls importFrom`);
  const r = run(f, [root]);
  report(r.code === 0 && /\nPASS /.test('\n' + r.out), `${id} PASS on this tree (exit ${r.code})`);
}

// temp tree
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't640u-checks-lib-'));
try {
  const copyTree = (rel) => {
    const src = path.join(root, rel), dst = path.join(tmp, rel);
    if (!fs.existsSync(src)) return;
    if (fs.statSync(src).isFile()) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); return; }
    for (const e of fs.readdirSync(src, { withFileTypes: true })) if (e.isDirectory() || /\.(m?js|json)$/.test(e.name)) copyTree(path.join(rel, e.name));
  };

  // (2) lib missing
  {
    const d = path.join(tmp, 'nolib/checks'); fs.mkdirSync(d, { recursive: true });
    for (const id of CHECKS) {
      fs.copyFileSync(path.join(root, 'checks', id + '.mjs'), path.join(d, id + '.mjs'));
      const r = run(path.join(d, id + '.mjs'), [root]);
      report(r.code === 1 && /FAIL checks\/lib\.mjs not importable/.test(r.out) && new RegExp(`FAIL ${id}`).test(r.out), `${id} without lib.mjs: FAIL (exit ${r.code})`);
    }
  }

  // (3) planted regressions
  // t640u step 6: + layout/doc.js (photo-tv.js now imports viewportOf from it, H9). Copy list only; no assertion changed.
  for (const rel of ['photo-tv', 'shared', 'layout.json', 'layout/doc.js', 'checks/lib.mjs', ...CHECKS.map((id) => `checks/${id}.mjs`)]) copyTree(rel);
  const orig = {};
  // t640u step 7: + panel (photo-tv/panel.skin.js, already in the copied photo-tv/ dir; shared/skin.js is in the copied shared/)
  const FILES = { ptv: 'photo-tv/photo-tv.js', inlay: 'photo-tv/sign-inlay.js', pose: 'photo-tv/panel-pose.js', panel: 'photo-tv/panel.skin.js' };
  for (const [k, rel] of Object.entries(FILES)) orig[k] = fs.readFileSync(path.join(tmp, rel), 'utf8');
  const restore = () => { for (const [k, rel] of Object.entries(FILES)) fs.writeFileSync(path.join(tmp, rel), orig[k]); };
  const plant = (file, from, to) => {
    const s = orig[file], n = s.split(from).length - 1;
    if (n !== 1) return `plant target found ${n}x (want 1): ${from.slice(0, 70)}`;
    fs.writeFileSync(path.join(tmp, FILES[file]), s.replace(from, to)); return null;
  };
  const runTmp = (id) => run(path.join(tmp, 'checks', id + '.mjs'), [tmp]);

  for (const id of CHECKS) { const r = runTmp(id); report(r.code === 0, `control: unmutated temp copy, ${id} PASS (exit ${r.code})`); }

  // [check, assertion, file, from, to, expected FAIL line regex]
  const P = [
    // t457u-sign-centered
    ['t457u-sign-centered', 'inlaySign x = 0', 'inlay', 'x = 0;   // Blake t457u', 'x = x;   // Blake t457u', /^FAIL lx 0\.24 ly 0\.5: x=0\.[1-9]/m],
    ['t457u-sign-centered', 'rail side', 'inlay', "const side = y >= 0 ? 'top' : 'bottom';", "const side = y >= 0 ? 'bottom' : 'top';", /^FAIL .*side=bottom \(want top\)/m],
    ['t457u-sign-centered', 'rail y', 'inlay', 'y = side === \'top\' ? (outerHh - ey) : (-outerHh + ey);', 'y = side === \'top\' ? (outerHh - ey * 1.1) : (-outerHh + ey);', /^FAIL lx [^:]*: x=0\.000000 side=top \(want top\) y=/m],
    ['t457u-sign-centered', 'source pin textAlign center', 'ptv', "g.font = px + 'px ' + family; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';\n    const tx = w / 2, ty = h / 2 + px * 0.04;\n    // gold", "g.font = px + 'px ' + family; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';\n    const tx = w / 2, ty = h / 2 + px * 0.04;\n    // gold", /^FAIL lettering centred in the plaque: textAlign center x1/m],
    ['t457u-sign-centered', 'source pin tx = w / 2', 'ptv', "const tx = w / 2, ty = h / 2 + px * 0.04;\n    // gold", "const tx = w / 2 + 8, ty = h / 2 + px * 0.04;\n    // gold", /^FAIL lettering centred in the plaque: .*tx = w \/ 2 x1/m],
    ['t457u-sign-centered', 'runtime textAlign (source pins still pass)', 'ptv', "const tx = w / 2, ty = h / 2 + px * 0.04;\n    // gold", "g.textAlign = 'start'; const tx = w / 2, ty = h / 2 + px * 0.04;\n    // gold", /^FAIL fillText textAlign 'start' is 'center'/m],
    ['t457u-sign-centered', 'runtime x = w / 2 (source pins still pass)', 'ptv', 'g.fillText(NEON_TEXT, tx, ty);   // wide halo', 'g.fillText(NEON_TEXT, tx - 40, ty);   // wide halo', /^FAIL fillText x = w \/ 2 \+ -40/m],
    ['t457u-sign-centered', 'runtime draw sequence', 'ptv', "g.strokeText(NEON_TEXT, tx, ty);   // thin painted keyline", "g.fillText(NEON_TEXT, tx, ty);   // thin painted keyline", /^FAIL draw sequence/m],
    ['t457u-sign-centered', 'signTextures exported', 'ptv', 'export function signTextures(', 'function signTextures(', /^FAIL importFrom: photo-tv\.js does not export: signTextures/m],
    ['t457u-sign-centered', 'signTextures runs', 'ptv', "  const family = '\"' + fontFamily", "  if (fontFamily) throw new Error('planted');\n  const family = '\"' + fontFamily", /^FAIL signTextures\('Zuniga Mission'\) runs on the stub canvas \(planted\)/m],
    ['t457u-sign-centered', 'lettering text', 'ptv', "const NEON_TEXT = 'Precious Memories';", "const NEON_TEXT = 'Precious  Memories';", /^FAIL every text draw is 'Precious Memories' \(0 of 5\)/m],
    // t640u step 7 MEASUREMENT CHANGE (target moved only): the 1024 width now lives in photo-tv/panel.skin.js (read via canvasSize)
    ['t457u-sign-centered', 'canvas 1024 wide', 'panel', 'signW: { desktop: 1024, phone: 1024 }', 'signW: { desktop: 1000, phone: 1024 }', /^FAIL lettering drawn on 2 canvases 1024 wide/m],
    // t470u-panel-steady
    ['t470u-panel-steady', 'applyPanelWorldPose = stored pose', 'pose', 'lock.position.set(pose.p[0], pose.p[1], pose.p[2]);', 'lock.position.set(pose.p[0], pose.p[1], 0);', /^FAIL applyPanelWorldPose: lock = stored pose exactly/m],
    ['t470u-panel-steady', 'steadyPanel never reads live camera', 'pose', "export function steadyPanel(state, lock, liveCam, refReady, bake, ver) {\n", "export function steadyPanel(state, lock, liveCam, refReady, bake, ver) {\n  if (liveCam && liveCam.position) lock.position.copy(liveCam.position);\n", /^FAIL steadyPanel, reference not ready: no live-camera pose/m],
    ['t470u-panel-steady', 'steadyPanel waits for the reference', 'pose', "if (!refReady) { if (lock.visible !== false) lock.visible = false; return 'wait'; }", "if (!refReady && false) { if (lock.visible !== false) lock.visible = false; return 'wait'; }", /^FAIL steadyPanel, reference not ready: no live-camera pose, no bake \(bakes 1\)/m],
    ['t470u-panel-steady', 'steadyPanel hides the lock until baked', 'pose', "if (!refReady) { if (lock.visible !== false) lock.visible = false; return 'wait'; }", "if (!refReady) { return 'wait'; }", /^FAIL steadyPanel, reference not ready: lock hidden until baked/m],
    ['t470u-panel-steady', 'steadyPanel bakes once when ready', 'pose', '  bake();\n  state.pose = bakePanelPose(lock);', '  state.pose = bakePanelPose(lock);', /^FAIL steadyPanel, reference ready: baked once \(bakes 0\)/m],
    ['t470u-panel-steady', 'place() bakes through bakePanel', 'ptv', 'orbitReady && layoutSettled, bakePanel, window.__homeLayoutVer', 'orbitReady && layoutSettled, () => { }, window.__homeLayoutVer', /^FAIL place\(\), orbit \+ layout ready: baked once from the reference camera \(bakes 0\)/m],
    ['t470u-panel-steady', 'steadyPanel no rebake', 'pose', 'if (state.pose && (state.ver === ver || !refReady))', 'if (false && state.pose && (state.ver === ver || !refReady))', /^FAIL steadyPanel after bake, pointer-orbit camera/m],
    ['t470u-panel-steady', 'refCamPose null until ready (no live fallback)', 'ptv', 'if (!O || !O.ok || !(O.R > 0)) return null;', 'if (!O || !O.ok || !(O.R > 0)) return cam;', /^FAIL refCamPose, no orbit: null/m],
    ['t470u-panel-steady', 'refCamPose source: no return-camera fallback', 'ptv', 'if (!O || !O.ok || !(O.R > 0)) return null;', 'if (!O || !O.ok || !(O.R > 0)) return cam;', /^FAIL refCamPose\(\): no `return c` \/ live-camera fallback/m],
    // t640u step 8 (target moved only): refCamPose now spells the defaults / fov as HOME_CAMERA.* (shared/orbit.js); same mutation values
    ['t470u-panel-steady', 'refCamPose pose from layout yaw / pitch', 'ptv', 'const y = Lc.yaw != null ? +Lc.yaw : HOME_CAMERA.yaw, p', 'const y = Lc.yaw != null ? +Lc.yaw : 0.7, p', /^FAIL refCamPose, ready \(defaults\): position on the orbit/m],
    ['t470u-panel-steady', 'refCamPose fov / near / far', 'ptv', 'refC.fov = HOME_CAMERA.fov; refC.aspect = cam.aspect;', 'refC.fov = 45; refC.aspect = cam.aspect;', /^FAIL refCamPose, ready \(layout yaw\/pitch\): fov 38/m],
    ['t470u-panel-steady', 'refCamPose reads live camera aspect only', 'ptv', '  refC.lookAt(O.cx, O.cy, O.cz);\n  refC.updateMatrixWorld(true);\n  return refC;', '  refC.lookAt(O.cx, O.cy, O.cz);\n  refC.updateMatrixWorld(true);\n  refC.userData = cam.matrixWorld;\n  return refC;', /^FAIL refCamPose, ready \(layout yaw\/pitch\): returns the reference camera, never the live one \(live camera/m],
    ['t470u-panel-steady', 'place() never copies live camera (runtime)', 'ptv', "      if (!c0 || !c0.isPerspectiveCamera) return;\n      const orbit", "      if (!c0 || !c0.isPerspectiveCamera) return;\n      lock.quaternion.copy(c0.quaternion);\n      const orbit", /^FAIL place\(\), orbit not ready: no bake, lock hidden, live camera not read \(live camera boot read: quaternion\)/m],
    ['t470u-panel-steady', 'place() never copies live camera (source)', 'ptv', "      if (!c0 || !c0.isPerspectiveCamera) return;\n      const orbit", "      if (!c0 || !c0.isPerspectiveCamera) return;\n      lock.quaternion.copy(c0.quaternion);\n      const orbit", /^FAIL place\(\): never copies the live camera onto the lock/m],
    ['t470u-panel-steady', 'place() waits for orbit + layout', 'ptv', 'steadyPanel(poseState, lock, c0, orbitReady && layoutSettled, bakePanel,', 'steadyPanel(poseState, lock, c0, orbitReady || true, bakePanel,', /^FAIL place\(\), orbit not ready: no bake/m],
    ['t470u-panel-steady', 'place() waits for layout runtime', 'ptv', '&& !!(window.__layoutRuntime && window.__layoutRuntime.ready) &&', '&& true &&', /^FAIL place\(\), layout runtime not ready: no bake/m],
    ['t470u-panel-steady', 'place() ignores non-perspective cameras', 'ptv', "      if (!c0 || !c0.isPerspectiveCamera) return;\n      const orbit", "      if (!c0) return;\n      const orbit", /^FAIL place\(\), non-perspective camera: ignored/m],
    ['t470u-panel-steady', 'place() goes through steadyPanel', 'ptv', '      steadyPanel(poseState, lock, c0, orbitReady && layoutSettled, bakePanel, window.__homeLayoutVer || 0);\n    };', '      if (orbitReady && layoutSettled) bakePanel();\n    };', /^FAIL place\(\): goes through steadyPanel/m],
    ['t470u-panel-steady', 'place() pose camera is the reference camera', 'ptv', "      if (!c0 || !c0.isPerspectiveCamera) return;\n      const orbit", "      if (!c0 || !c0.isPerspectiveCamera) return;\n      const c = c0;\n      const orbit", /^FAIL place\(\): pose camera is the reference camera \(c0\)/m],
    ['t470u-panel-steady', 'place() no "pivot follows the camera" path', 'ptv', "      if (!c0 || !c0.isPerspectiveCamera) return;\n      const orbit", "      if (!c0 || !c0.isPerspectiveCamera) return;\n      // Pivot follows the camera\n      const orbit", /^FAIL place\(\): no per-frame "pivot follows the camera" path/m],
    ['t470u-panel-steady', 'mount: refCam thin caller', 'ptv', 'const refCam = () => refCamPose(refC, dbg.homeOrbit, window, camera);', 'const refCam = () => refCamPose(refC, dbg.homeOrbit, window, camera) || camera;', /^FAIL mountPhotoTV: refCam is the one-line caller/m],
    ['t470u-panel-steady', 'mount: place thin caller', 'ptv', 'const place = makePanelPlace(dbg, poseState, lock, bakePanel, steadyPanel);', 'const place = (r, s, c0) => { if (c0) lock.position.copy(c0.position); };', /^FAIL mountPhotoTV: place is the one-line caller/m],
    ['t470u-panel-steady', 'bakePanel pose camera = refCam()', 'ptv', '    const bakePanel = () => {\n      const c = refCam();', '    const bakePanel = () => {\n      const c = refCam() || camera;', /^FAIL bakePanel\(\): pose camera is `const c = refCam\(\);`/m],
    ['t470u-panel-steady', 'hooks call place()', 'ptv', 'glow.onBeforeRender = place; tv.screen.onBeforeRender = place;', 'glow.onBeforeRender = place;', /^FAIL onBeforeRender hooks \+ renderer\.render wrapper call place\(\)/m],
    ['t470u-panel-steady', 'refCamPose / makePanelPlace exported', 'ptv', 'export function makePanelPlace(', 'function makePanelPlace(', /^FAIL importFrom: photo-tv\.js does not export: makePanelPlace/m],
  ];
  for (const [id, what, file, from, to, want] of P) {
    restore();
    const bad = plant(file, from, to);
    if (bad) { report(false, `${id} plant "${what}": ${bad}`); continue; }
    const r = runTmp(id);
    const ok = r.code === 1 && want.test(r.out) && new RegExp(`^FAIL ${id}$`, 'm').test(r.out);
    report(ok, `${id} plant "${what}": FAIL (exit ${r.code}${ok ? '' : '; expected line ' + want + ' not seen'})`);
    if (!ok) console.log(r.out.split('\n').filter((l) => l.startsWith('FAIL')).slice(0, 6).map((l) => '      ' + l).join('\n'));
  }
  restore();
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });   // the check's own mkdtemp dir only
}
console.log(fail ? 'FAIL t640u-checks-lib' : 'PASS t640u-checks-lib');
process.exit(fail ? 1 : 0);
