// t470u-title-amp-occluded (Blake ask t470u, desktop Chrome amp view: "this needs to disappear in any spots the amp would block
// regular vision" - the ZUNIGA / Folk Blues title drew on top of the amp's top surface). In body mode 'amp', layout/title.js place()
// must leave the world pose alone (t457u: the word stays in the air by the guitar) but must NOT use the on-top path: depthTest and
// depthWrite stay on, renderOrder is not the on-top 1000 (back to BASE_RO 11), and no depth-clearing onBeforeRender hook, so the amp
// occludes the title. Walk / Explore keeps the on-top path (renderOrder 1000 + clear hook) unchanged.
// UNION (Dec 14 2026, Blake-approved suite plan /workspace/website/suite-algorithm-12.14.md): t457u-title-amp-world was merged in, every
// assertion kept with its label. (4) t457u: place() mode amp at fov 38/72/95 leaves the mesh untouched and not on top (renderOrder != 1000);
// (5) t457u/t452u fold: show-mode on-screen size ratio vs home at fov 38/72/95 = 1 +-1%; (6) t457u: index.html zgWordTick hands the word tick
// 'walk' while body[data-mode] is 'amp' (page mode 'show' or 'walk') and leaves show / walk unchanged.
// t457u history: (t470u MEASUREMENT CHANGE: its old "renderOrder 1000 on top in amp" row became "NOT on top"; logs
// checks/logs/t457u-title-amp-world-{before,after,t470u-before,t470u-after}.log), t963u fold of the retired t452u-title-amp-size show-mode rows.
// Exits nonzero on fail. Runs: Node (no browser). Runtime < 1 s.
// Evidence (new check: FAIL before the fix, PASS after):
//   before fix (1d248ab): checks/logs/t470u-title-amp-occluded-before.log -> FAIL (exit 1)
//   after fix:            checks/logs/t470u-title-amp-occluded-after.log  -> PASS (exit 0)
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const body = { dataset: { mode: 'show' }, classList: { contains: (c) => c === 'zg-reveal-done' } };
globalThis.document = { body, addEventListener() {} };
globalThis.window = {};
globalThis.location = { search: '' };
const { place } = await import(pathToFileURL(path.join(root, 'layout/title.js')).href);

let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };
const T = { cx: 0.1, cy: 0.2, s: 3.7, rz: 0.05, depth: 420 };
const mk = (calls) => {
  const mat = { depthTest: true, depthWrite: true, transparent: false, opacity: 1 };
  const tag = { renderOrder: 11 };
  return { scale: { x: 1, setScalar() { calls.push('scale'); } }, position: { set() { calls.push('position'); } },
    quaternion: { copy() { calls.push('quaternion'); } }, material: mat, renderOrder: 11, rotateZ() { calls.push('rotateZ'); },
    updateMatrixWorld() {}, getObjectByName: (n) => (n === 'zg-tagline' ? tag : null), tag };
};
const cam = { fov: 72, aspect: 1.5, position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } };

// (1) walk first (on-top path, as today), capture the clear hook
body.dataset.mode = 'walk';
const wc = [], wm = mk(wc); place(wm, cam, T);
const clearHook = Object.prototype.hasOwnProperty.call(wm, 'onBeforeRender') ? wm.onBeforeRender : null;
report(wm.renderOrder === 1000, `walk: on top (renderOrder ${wm.renderOrder}, want 1000)`);
report(typeof clearHook === 'function', 'walk: depth-clear onBeforeRender hook set (Explore unchanged)');
report(wc.length === 0, `walk: mesh pose untouched (calls: ${wc.join(',') || 'none'})`);

// (2) amp, fresh mesh and a mesh coming from walk (leftover on-top state must be cleared)
for (const [label, prep] of [['fresh', null], ['after walk', 'walk'], ['after show', 'show']]) {
  const calls = [], m = mk(calls);
  if (prep) { body.dataset.mode = prep; place(m, cam, T); }
  calls.length = 0;
  body.dataset.mode = 'amp';
  place(m, cam, T);
  report(calls.length === 0, `amp (${label}): mesh pose untouched (calls: ${calls.join(',') || 'none'})`);
  report(m.material.depthTest === true && m.material.depthWrite === true, `amp (${label}): depthTest ${m.material.depthTest} depthWrite ${m.material.depthWrite}`);
  report(m.renderOrder !== 1000 && m.renderOrder === 11, `amp (${label}): renderOrder ${m.renderOrder} (want BASE_RO 11, not on-top 1000)`);
  report(m.tag.renderOrder !== 1001, `amp (${label}): Folk Blues renderOrder ${m.tag.renderOrder} (not on-top 1001)`);
  const hook = Object.prototype.hasOwnProperty.call(m, 'onBeforeRender') ? m.onBeforeRender : undefined;
  report(hook === undefined || (clearHook && hook !== clearHook), `amp (${label}): no depth-clearing onBeforeRender`);
}

// (3) source: place() must not route amp through setTop(mesh, true)
const src = fs.readFileSync(path.join(root, 'layout/title.js'), 'utf8');
const pm = src.match(/export function place\([\s\S]*?\n\}/);
if (!pm) report(false, 'title.js: place() not found');
else {
  const lines = pm[0].split('\n');
  const bad = lines.filter((l) => /'amp'/.test(l) && /setTop\(\s*mesh\s*,\s*true\s*\)/.test(l));
  report(bad.length === 0, `title.js place(): no setTop(mesh, true) on an amp line (${bad.length} found)`);
  const ampClear = lines.filter((l) => /'amp'/.test(l) && /clearDepth/.test(l));
  report(ampClear.length === 0, 'title.js place(): no clearDepth for amp');
}

// ---- (4)-(6): merged in from t457u-title-amp-world (same labels) ----
// (4) place() in amp mode leaves the world pose alone, at three fovs
for (const fov of [38, 72, 95]) {
  body.dataset.mode = 'amp';
  const calls = [];
  const mat = { depthTest: true, depthWrite: true, transparent: false, opacity: 1 };
  const mesh = { scale: { x: 1, setScalar() { calls.push('scale'); } }, position: { set() { calls.push('position'); } },
    quaternion: { copy() { calls.push('quaternion'); } }, material: mat, renderOrder: 11, rotateZ() { calls.push('rotateZ'); },
    updateMatrixWorld() {}, getObjectByName: () => null };
  const fcam = { fov, aspect: 1.5, position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } };
  place(mesh, fcam, T);
  report(calls.length === 0, `place() mode amp fov ${fov}: mesh untouched (calls: ${calls.join(',') || 'none'})`);
  report(mesh.renderOrder !== 1000, `place() mode amp fov ${fov}: depth-tested, not on top (renderOrder ${mesh.renderOrder}, not 1000; t470u)`);
}

// (5) show-mode on-screen size: saved scale is tuned for home fov 38; place() scales by tan(fov/2)/tan(19deg)
const sizeShow = (fov) => {
  body.dataset.mode = 'show';
  const mesh = { scale: { x: 1, setScalar(v) { this.x = v; } }, position: { set() {} }, quaternion: { copy() {} },
    material: null, renderOrder: 0, rotateZ() {}, updateMatrixWorld() {}, getObjectByName: () => null };
  place(mesh, { fov, aspect: 1.5, position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } }, { cx: 0.1, cy: 0.2, s: 3.7, rz: 0, depth: 420 });
  return mesh.scale.x / (2 * 420 * Math.tan(fov * Math.PI / 360)); // on-screen height fraction
};
const homeShow = sizeShow(38);
for (const fov of [38, 72, 95]) {
  const r = sizeShow(fov) / homeShow;
  report(Math.abs(r - 1) <= 0.01, `place() mode show fov ${fov}: on-screen size ratio vs home = ${r.toFixed(4)} (want 1 +-1%; t452u fold)`);
}

// (6) index.html zgWordTick: amp -> walk for the word tick
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const zm = html.match(/zgWordTick = function zgWordTick\(dt, camera, mode\) \{[\s\S]*?\n\}/);
if (!zm) report(false, 'index.html: zgWordTick wrapper not found');
else {
  const seen = [];
  const zgW = { tick: (dt, cam, md) => seen.push(md) };
  const fn = new Function('zgW', 'document', 'let zgWordTick; ' + zm[0] + '; return zgWordTick;')(zgW, globalThis.document);
  for (const [bodyMode, pageMode, want] of [['amp', 'show', 'walk'], ['amp', 'walk', 'walk'], ['show', 'show', 'show'], ['walk', 'walk', 'walk']]) {
    body.dataset.mode = bodyMode; seen.length = 0; fn(0.016, {}, pageMode);
    report(seen[0] === want, `zgWordTick body ${bodyMode} page ${pageMode}: word tick mode ${seen[0]} (want ${want})`);
  }
}
console.log(fail ? 'FAIL t470u-title-amp-occluded' : 'PASS t470u-title-amp-occluded');
process.exit(fail ? 1 : 0);
