// t640u-motion-shared (Blake pt640u Dec 1 2026: "the way we designed this app should allow us ... take the modulization of certain
// movements and just reapply them. The notebook doesn't move like the guitar and it has inverted rotation dynamics.")
// Protects: ONE shared show-orbit module, motion/orbit.js (pure: no three, no DOM, no globals), used by BOTH the home guitar
// (index.html) and the ZP pad (zuniga-philosophy/zp-landing.js), with the home's numbers and the CAMERA (not the object) orbiting.
//   - motion/orbit.js exists, has no import / document / window / THREE; constants = home values (spin 0.032 / 0.08 / ease 2, delay 3 s,
//     SENS .0048 / .0026, gain 1.2, pitch -1.35..1.45, damp 12)
//   - index.html and zp-landing.js import it; neither keeps its own drag / spin maths (no 'showYaw -=', no 'dx * s * 1.2', no
//     smoothstep spin, no SENS_ constants of its own, no 'pad.group.rotation.y' / 'rotation.y =' driven by a drag or spin in zp-*.js)
//   - same function, same sign: a rightward drag moves the yaw the same way for both; the ZP page applies it as orbitOffset (camera position)
//   - spin step: module step reproduces the original inline home formula exactly (frame by frame) and is what both pages call
//   - failure isolation: per-frame use in both pages is wrapped in try/catch with a static-pose fallback
// Runs: Node, < 1 s. Exits nonzero on fail. Optional root: argv[2] or $CHECK_ROOT.
// Evidence: before (HEAD ebea31b files, a git-show HEAD ebea31b copy (kept outside the repo in zp-landing-notes/scratch-t640u/t640u-before-root), no motion/ dir): checks/logs/t640u-motion-shared-before.log FAIL;
//   after: checks/logs/t640u-motion-shared-after.log PASS.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let fails = 0;
const t = (name, ok, d) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (d ? ' — ' + d : '')); if (!ok) fails++; };
const rd = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch (_) { return ''; } };
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

const modSrc = rd('motion/orbit.js');
t('motion/orbit.js exists', modSrc.length > 0);
const modCode = strip(modSrc);
t('module is pure: no import, no THREE, no document / window / globalThis / requestAnimationFrame', modSrc.length > 0 && !/\bimport\b|THREE|\bdocument\b|\bwindow\b|globalThis|requestAnimationFrame/.test(modCode));

let O = null;
try { O = await import(pathToFileURL(path.join(root, 'motion/orbit.js')).href); } catch (e) { O = { __err: String(e) }; }
const ok = O && !O.__err;
t('constants = the original home values', ok && O.SPIN.homeRadPerSec === 0.032 && O.SPIN.amp8RadPerSec === 0.08 && O.SPIN.easeS === 2 && O.SPIN_DELAY_S === 3
  && O.SENS_TOUCH === 0.0048 && O.SENS_MOUSE === 0.0026 && O.DRAG_GAIN === 1.2 && O.PITCH_MIN === -1.35 && O.PITCH_MAX === 1.45 && O.DAMP_K === 12, O && O.__err);

const home = rd('index.html'), homeC = strip(home);
const zpLand = strip(rd('zuniga-philosophy/zp-landing.js'));
const zpAll = ['zp-landing.js', 'zp-entrance.js', 'zp-fit.js', 'zp-scene.js', 'zp-font.js'].map((f) => strip(rd('zuniga-philosophy/' + f))).join('\n');
t('index.html loads motion/orbit.js by a CAUGHT dynamic import after first paint (t640u MC: was a static import)', /requestAnimationFrame\(\(\) => setTimeout\(\(\) => import\('\.\/motion\/orbit\.js'\)/.test(homeC) && /import\('\.\/motion\/orbit\.js'\)[\s\S]{0,300}\.catch\(/.test(homeC));
t('index.html has NO static import of motion/orbit.js (first paint never waits for it)', !/(^|\n)\s*import\b[^\n(]*from\s*['"][^'"]*motion\/orbit\.js['"]/.test(homeC));
t('zp-landing.js imports motion/orbit.js (dynamic import: its own failure domain)', /import\(['"]\.\.\/motion\/orbit\.js['"]\)/.test(zpLand));
t('index.html keeps no copy of the drag / spin maths', !/showYaw|showPitch|(?<![.\w])sYaw\s*[+-]?=[^=]|(?<![.\w])sPitch\s*[+-]?=[^=]|dx \* s \* 1\.2|homeRadPerSec: 0\.032/.test(homeC), 'inline showYaw / sYaw / drag gain / spin literal');
t('window.__amp9Spin exists from the start and is replaced by the shared SPIN once loaded (layout/camera.js mutates homeRadPerSec)', /window\.__amp9Spin = \{\};/.test(homeC) && /window\.__amp9Spin = M\.SPIN;/.test(homeC) && /Object\.assign\(M\.SPIN, window\.__amp9Spin\)/.test(homeC));
t('home __dbg orbit / releaseOrbit / showT still exist', /orbit\(yaw, pitch\)/.test(homeC) && /releaseOrbit\(\)/.test(homeC) && /get showT\(\)/.test(homeC));
t('zuniga-philosophy/*.js keep no spin / drag maths (no smoothstep spin, no sensitivities, no 0.032, no damp)',
  !/0\.032|0\.0048|0\.0026|\b1\.2\b.*dx|u \* u \* \(3 - 2 \* u\)|Math\.exp\(-/.test(zpAll));
t('the ZP pad is never rotated by drag or spin (no pad.group.rotation.y / .yaw writes)', !/rotation\.y\s*[-+]?=|\.rotation\.set\([^)]*yaw/.test(zpLand));
t('ZP applies the orbit as a CAMERA position: orbitOffset -> camera.position.set, then lookAt the pad centre', /orbitOffset\(/.test(zpLand) && /camera\.position\.set\(t\[0\] \+ off\.x/.test(zpLand) && /camera\.lookAt\(t\[0\], t\[1\], t\[2\]\)/.test(zpLand));
t('ZP drag + step call the shared dragOrbit / stepOrbit', /M\.dragOrbit\(orb, dx, dy,/.test(zpLand) && /M\.stepOrbit\(orb, /.test(zpLand));
t('failure isolation: ZP wraps drag / step / offset in try/catch with a static-pose fallback; home wraps step / offset', /try \{ M\.dragOrbit/.test(zpLand) && /try \{ M\.stepOrbit/.test(zpLand) && /try \{ off = M\.orbitOffset/.test(zpLand) && /catch \(e\) \{ off = \{/.test(home));

if (ok) {
  // same function, same sign: rightward drag (dx > 0) from the same pose gives the same yaw change for the home orbit and the ZP orbit
  const homeO = O.createOrbit({ yaw: 0.6, pitch: 0.55 }), zpO = O.createOrbit({ yaw: 0, pitch: 0.11 });
  O.dragOrbit(homeO, 100, 0, true); O.dragOrbit(zpO, 100, 0, true);
  const hy = homeO.yaw - 0.6, zy = zpO.yaw - 0;
  t('rightward drag: home and ZP yaw move the same way, by the same amount (-dx * .0048 * 1.2)', hy < 0 && zy < 0 && Math.abs(hy - zy) < 1e-12 && Math.abs(hy + 100 * 0.0048 * 1.2) < 1e-12, hy + ' / ' + zy);
  const sy0 = [homeO.sYaw, zpO.sYaw];
  for (let i = 0; i < 40; i++) { O.stepOrbit(homeO, 1 / 60, { spinning: false }); O.stepOrbit(zpO, 1 / 60, { spinning: false }); }
  t('the smoothed (camera) yaw follows the drag the same way on both pages (both decrease for a rightward drag)', homeO.sYaw < sy0[0] && zpO.sYaw < sy0[1], (homeO.sYaw - sy0[0]).toFixed(3) + ' / ' + (zpO.sYaw - sy0[1]).toFixed(3));
  O.dragOrbit(zpO, 0, 100000, false);
  t('pitch clamps at -1.35 .. 1.45 for a dragged ZP orbit', zpO.pitch === 1.45);
  O.dragOrbit(zpO, 0, -1e6, false);
  t('pitch clamps at -1.35', zpO.pitch === -1.35);
  // spin: the module reproduces the original inline home formula exactly, frame by frame
  const ref = { yaw: 0.6, sYaw: 0.6, pitch: 0.55, sPitch: 0.55, t: 0 }, mod = O.createOrbit({ yaw: 0.6, pitch: 0.55 });
  const damp = (k, dt) => 1 - Math.exp(-k * dt);
  let worst = 0;
  for (let i = 0; i < 60 * 10; i++) {
    const dt = 1 / 60;
    ref.t += dt; if (ref.t > 3) { const u = Math.min(1, (ref.t - 3) / 2); ref.yaw += dt * 0.032 * u * u * (3 - 2 * u); }
    ref.sYaw += (ref.yaw - ref.sYaw) * damp(12, dt); ref.sPitch += (ref.pitch - ref.sPitch) * damp(12, dt);
    O.stepOrbit(mod, dt, { spinning: true, radPerSec: O.SPIN.homeRadPerSec });
    worst = Math.max(worst, Math.abs(ref.yaw - mod.yaw), Math.abs(ref.sYaw - mod.sYaw));
  }
  t('10 s of spin steps = the original inline home formula exactly (0 until 3 s, eased 2 s, then 0.032 rad/s)', worst < 1e-12, 'worst diff ' + worst);
  const still = O.createOrbit({ yaw: 0, pitch: 0 }); for (let i = 0; i < 600; i++) O.stepOrbit(still, 1 / 60, { spinning: false });
  t('spinning:false (reduced motion / intro): no idle spin', still.yaw === 0);
  const dr = O.createOrbit({ yaw: 0, pitch: 0 }); for (let i = 0; i < 300; i++) O.stepOrbit(dr, 1 / 60); const before = dr.yaw; O.dragOrbit(dr, 10, 0, false);
  t('a drag restarts the 3 s spin clock', before > 0 && dr.t === 0);
}
console.log((fails ? 'FAIL' : 'PASS') + ' t640u-motion-shared' + (fails ? ' (' + fails + ' fails)' : ''));
process.exit(fails ? 1 : 0);
