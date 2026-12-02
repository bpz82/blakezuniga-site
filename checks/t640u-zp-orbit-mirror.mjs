// t689u MEASUREMENT CHANGE (Blake t689u, 12:31 PM ET Dec 2 2026: "turn down the sensitivity 2 or 3 notches" -- the look-around, not the app row):
// GUITAR_ORBIT sensTouch / sensMouse 0.0048 / 0.0026 -> 0.00288 / 0.00156 (0.6x). Only the sensitivity number pins (and their products) move;
// every sign, dragK 1.2, 0.032 rad/s, delay 3, ease 2, damp 12, pitch -1.35..1.45 and every tolerance are unchanged. Tightened (not loosened): the no-own-maths rows also forbid the new
// literals 0.00288 / 0.00156 in zp-orbit.js / zp-*.js (old literals still forbidden). Earlier history kept below.
// t640u step 13 MEASUREMENT CHANGE (Decision 10, Blake 7:58 PM ET Dec 1 2026; screen-space). The old last row said a rightward drag
// moving the camera LEFT made the pad "turn like the guitar": that was about the code formula (same yaw sign as the guitar), not the
// screen. On screen the guitar sits 6 units BEHIND the home pivot and the notebook sits ON its pivot, so the same camera yaw moved them
// opposite ways (checks/t640u-orbit-direction.mjs: guitar drag-right screen sign -1, pinned in t640u-orbit-shared). zp-orbit.js now
// hands NOTEBOOK_ORBIT = { ...GUITAR_ORBIT, frame: 'object' } (config only). Rows flipped honestly, none loosened, every number pin kept:
//   - config row: exactly that object (one spread, frame 'object', pitch kept), no other override; the SIGNS row: frame 'object' (sign -1)
//   - drag rows: ZP yaw moves by EXACTLY the home amount the OTHER way (zp.yaw - y0 === -(home.yaw - y0), 1e-12); pitch exactly equal
//   - spin row: exactly the home amount the other way (yaw DOWN), same 3 s delay / 2 s ease / 0.032 rad/s
//   - last row: a rightward drag moves the camera RIGHT round the pad (x offset > 0): the pad's near face shifts left on screen, the
//     guitar's sign. The home-side rows (numbers, wiring, frame camera, index.html identity) are unchanged.
// t640u step 12 MEASUREMENT CHANGE (WEBSITE t640u PLAN step 12, Claude review pending): the home show-orbit left index.html's inline
// code in step 8 (shared/orbit.js), so the OLD file's inline parse already FAILED on af8164b (7 fails, measured on the clean af8164b copy).
// New file on that af8164b copy: 3 fails, all ZP-side (zp-orbit.js not yet an adapter): checks/logs/t640u-zp-orbit-mirror-t640u-step12-before.log.
// The home numbers are now read from GUITAR_ORBIT, the home signs from shared/orbit.js's source + index.html's ORB wiring; zp-orbit.js
// may import ../shared/orbit.js (its only import) and must hand GUITAR_ORBIT unchanged (frame camera). Every sign pin and the independent
// numeric re-implementation of the home formula are unchanged; orbitOffset is fed a plain { sYaw, sPitch } (the shared state is read-only).
// After: -t640u-step12-after.log (PASS).
// t640u-zp-orbit-mirror (Blake pt640u Dec 1 2026: "The notebook doesn't move like the guitar and it has inverted rotation dynamics.")
// Protects: the ZP page's orbit (zuniga-philosophy/zp-orbit.js) is a MIRROR of the home guitar's INLINE show-orbit in index.html
// (lookBy: showYaw / showPitch; render loop: showT delay + AMP9_SPIN ease, damp(12), camera.position = centre + (sin yaw cos pitch,
// sin pitch, cos yaw cos pitch) * R): same numbers, same signs, same direction. The CAMERA orbits the pad; the pad is never rotated.
// WB-42 will replace the mirror with one shared module (then retire this check). The home is NOT touched this round.
//   - numbers are PARSED out of index.html's inline code (SENS_TOUCH / SENS_MOUSE, the 1.2 gain, the -1.35 / 1.45 clamp,
//     AMP9_SPIN.homeRadPerSec / easeS, the 3 s delay, damp(12), the camera.position sign pattern) and out of zp-orbit.js; they must be equal
//   - numeric: a rightward drag moves the ZP yaw the same way / amount as the home formula; 10 s of spin steps = the home inline formula
//   - the ZP pad is never rotated by drag / spin (no rotation writes in zp-*.js); the camera is placed with orbitOffset + lookAt
//   - zp-orbit.js is pure (no import / DOM / THREE), imported by zp-landing.js through a caught dynamic import, try/catch + static pose
//   - index.html is byte-identical to HEAD (git show HEAD:index.html): the home is untouched; it does not import any ZP / motion file
// Runs: Node, < 1 s. Exits nonzero on fail. Optional root: argv[2] or $CHECK_ROOT (index.html is always compared to HEAD of THIS repo).
// Evidence: before (HEAD ebea31b files copied by git show into a git-show HEAD ebea31b copy (kept outside the repo in zp-landing-notes/scratch-t640u/t640u-tmp-before/)): checks/logs/t640u-zp-orbit-mirror-before.log FAIL;
//   after: checks/logs/t640u-zp-orbit-mirror-after.log PASS.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const checksDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(checksDir, '..'));
let fails = 0;
const t = (name, ok, d) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (d ? ' — ' + d : '')); if (!ok) fails++; };
const rd = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch (_) { return ''; } };
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
const num = (m, i = 1) => (m ? parseFloat(m[i]) : NaN);

// ---------- the home's numbers (t640u step 12 MEASUREMENT CHANGE) ----------
// The home show-orbit left index.html's inline code in t640u step 8 (shared/orbit.js: GUITAR_ORBIT + createOrbit + orbitPosition;
// index.html: ORB = createOrbit({ ...GUITAR_ORBIT, radPerSec / easeS getters on AMP9_SPIN }, HOME_CAMERA), ORB.drag / ORB.step,
// camera = orbitPosition(centre, ORB.sYaw, ORB.sPitch, R)), so this check failed on af8164b already (inline parse = null). The home
// numbers are now read from GUITAR_ORBIT and the home SIGNS from shared/orbit.js's source (the camera frame: sign +1); index.html must
// wire the guitar orbit through them. Every sign pin and the independent numeric re-implementation below are unchanged.
const home = rd('index.html');
const sharedSrc = rd('shared/orbit.js'), sharedCode = strip(sharedSrc);
let SO = null;
try { SO = await import(pathToFileURL(path.join(root, 'shared/orbit.js')).href); } catch (e) { SO = { __err: String(e) }; }
const G = (!SO.__err && SO.GUITAR_ORBIT) || {};
const H = {
  sensT: G.sensTouch, sensM: G.sensMouse, gainYaw: G.dragK, gainPitch: G.dragK, pMin: G.pitch && G.pitch.min, pMax: G.pitch && G.pitch.max,
  rad: G.radPerSec, ease: G.easeS, delay: G.delayS, delay2: G.delayS, dampYaw: G.damp, dampPitch: G.damp, frame: G.frame,
  pos: /x: c\.x \+ Math\.sin\(yaw\) \* Math\.cos\(pitch\) \* R, y: c\.y \+ Math\.sin\(pitch\) \* R, z: c\.z \+ Math\.cos\(yaw\) \* Math\.cos\(pitch\) \* R/.test(sharedCode)
    && /const op = orbitPosition\(\{ x: cx, y: bc\.y, z: cz \}, ORB\.sYaw, ORB\.sPitch, R\); camera\.position\.set\(op\.x, op\.y, op\.z\);/.test(home),
  spinSign: /yaw \+= sign\(\) \* dt \* cfg\.radPerSec \* u \* u \* \(3 - 2 \* u\)/.test(sharedCode) && /if \(t > cfg\.delayS\) \{ const u = Math\.min\(1, \(t - cfg\.delayS\) \/ cfg\.easeS\)/.test(sharedCode),
  dragSign: /yaw -= sign\(\) \* dx \* s \* cfg\.dragK;/.test(sharedCode) && /pitch = Math\.max\(cfg\.pitch\.min, Math\.min\(cfg\.pitch\.max, pitch \+ dy \* s \* cfg\.dragK\)\)/.test(sharedCode) && /t = 0;/.test(sharedCode)
    && /const sign = \(\) => \(cfg\.frame === 'object' \? -1 : 1\);/.test(sharedCode),
  wired: /import \{[^}]*\bGUITAR_ORBIT\b[^}]*\bcreateOrbit\b[^}]*\} from '\.\/shared\/orbit\.js'/.test(home) && /const ORB = createOrbit\(\{ \.\.\.GUITAR_ORBIT, get radPerSec\(\) \{ return AMP9_SPIN\.homeRadPerSec; \}, get easeS\(\) \{ return AMP9_SPIN\.easeS; \} \}, HOME_CAMERA\);/.test(home)
    && /AMP9_SPIN = window\.__amp9Spin = \{ homeRadPerSec: GUITAR_ORBIT\.radPerSec, amp8RadPerSec: [\d.]+, easeS: GUITAR_ORBIT\.easeS \}/.test(home)
    && /ORB\.drag\(dx, dy, touch \? 'touch' : 'mouse'\)/.test(home) && /ORB\.step\(dt, /.test(home),
};
t('t640u MC: the home guitar orbit = shared/orbit.js GUITAR_ORBIT (SENS .00288 / .00156 since t689u, gain 1.2, pitch -1.35..1.45, spin 0.032 ease 2, delay 3, damp 12, frame camera) wired in index.html (ORB = createOrbit(GUITAR_ORBIT...), ORB.drag / ORB.step, camera = orbitPosition(ORB.sYaw, ORB.sPitch))',
  H.sensT === 0.00288 && H.sensM === 0.00156 && H.gainYaw === 1.2 && H.gainPitch === 1.2 && H.pMin === -1.35 && H.pMax === 1.45 && H.rad === 0.032 && H.ease === 2 && H.delay === 3 && H.delay2 === 3
  && H.dampYaw === 12 && H.dampPitch === 12 && H.frame === 'camera' && H.pos && H.spinSign && H.dragSign && H.wired, JSON.stringify(H));

// ---------- the ZP orbit (t640u step 12 MC: an adapter over shared/orbit.js createOrbit(GUITAR_ORBIT), no maths of its own) ----------
const orbSrc = rd('zuniga-philosophy/zp-orbit.js'), orbCode = strip(orbSrc);
const orbImports = [...orbCode.matchAll(/\bimport\b[^;]*?from\s*'([^']+)'|\bimport\s*\(\s*'([^']+)'/g)].map((m) => m[1] || m[2]);
t('zuniga-philosophy/zp-orbit.js exists and is pure (its ONLY import is ../shared/orbit.js; no THREE, document, window)',
  orbSrc.length > 0 && orbImports.length === 1 && orbImports[0] === '../shared/orbit.js' && !/THREE|\bdocument\b|\bwindow\b|globalThis|requestAnimationFrame/.test(orbCode), orbImports.join(' '));
const Z = {
  // step 13 MC: exactly { ...GUITAR_ORBIT, frame: 'object' } (was: GUITAR_ORBIT unchanged, no frame / spread)
  cfg: /const NOTEBOOK_ORBIT = Object\.freeze\(\{ \.\.\.GUITAR_ORBIT, frame: 'object' \}\);/.test(orbCode) && /=> sharedOrbit\(NOTEBOOK_ORBIT, \{ yaw, pitch \}\)/.test(orbCode)
    && (orbCode.match(/\.\.\./g) || []).length === 1 && (orbCode.match(/frame:/g) || []).length === 1 && !/pitch:\s*null|GUITAR_ORBIT\.\w+\s*=|sharedOrbit\(GUITAR_ORBIT/.test(orbCode),
  pitch: /PITCH_MIN = GUITAR_ORBIT\.pitch\.min, PITCH_MAX = GUITAR_ORBIT\.pitch\.max/.test(orbCode),
  drag: /o\.drag\(dx, dy, touch \? 'touch' : 'mouse'\)/.test(orbCode), step: /o\.step\(dt, \{ paused: !spinning \}\)/.test(orbCode),
  pos: /orbitPosition\(ORIGIN, o\.sYaw, o\.sPitch, R\)/.test(orbCode) && /ORIGIN = Object\.freeze\(\{ x: 0, y: 0, z: 0 \}\)/.test(orbCode),
  ownMaths: /[-+]=\s*-?\s*dx|Math\.(exp|sin|cos)|u \* u \* \(3 - 2 \* u\)|0\.0048|0\.0026|0\.00288|0\.00156|0\.032|\b1\.2\b/.test(orbCode),
};
t("zp-orbit.js uses exactly the home values: createOrbit(NOTEBOOK_ORBIT = { ...GUITAR_ORBIT, frame: 'object' }) (step 13 MC: the one override is the frame; pitch kept), PITCH_MIN / MAX from GUITAR_ORBIT, no numbers or maths of its own",
  Z.cfg && Z.pitch && !Z.ownMaths, JSON.stringify(Z));
t("zp-orbit.js SIGNS (step 13 MC, Decision 10): drag -> ORB-style drag(dx, dy, touch|mouse), step paused only when not spinning, offset = orbitPosition (sin yaw cos pitch, sin pitch, cos yaw cos pitch) * R; the home is frame camera (sign +1: yaw -= dx, spin yaw +=), the notebook frame 'object' (sign -1: yaw += dx, spin yaw -=)",
  Z.drag && Z.step && Z.pos && Z.cfg && H.dragSign && H.spinSign && H.pos && H.frame === 'camera');

// ---------- wiring in the ZP page ----------
const land = strip(rd('zuniga-philosophy/zp-landing.js'));
const zpAll = ['zp-landing.js', 'zp-entrance.js', 'zp-fit.js', 'zp-scene.js', 'zp-font.js'].map((f) => strip(rd('zuniga-philosophy/' + f))).join('\n');
t('zp-landing.js imports ./zp-orbit.js by a caught dynamic import (own failure domain) and drives it with dragOrbit / stepOrbit / orbitOffset',
  /import\('\.\/zp-orbit\.js'\)\.catch\(/.test(land) && /M\.dragOrbit\(orb, dx, dy,/.test(land) && /M\.stepOrbit\(orb, /.test(land) && /M\.orbitOffset\(orb, /.test(land));
t('failure isolation: drag / step / offset are in try/catch with a static-pose fallback', /try \{ M\.dragOrbit/.test(land) && /try \{ M\.stepOrbit/.test(land) && /try \{ off = M\.orbitOffset/.test(land) && /motionFailed/.test(land) && /if \(!off\) off = \{/.test(land));
t('the CAMERA orbits: camera.position = pad centre + orbitOffset, then lookAt the pad centre', /camera\.position\.set\(t\[0\] \+ off\.x, t\[1\] \+ off\.y, t\[2\] \+ off\.z\)/.test(land) && /camera\.lookAt\(t\[0\], t\[1\], t\[2\]\)/.test(land));
t('the ZP pad is never rotated by drag or spin (no rotation.y / .z / quaternion / yaw writes in zp-*.js; the only rotation writes are the fixed tilt pose set once and the tiny float tilt rotation.x)',
  !/\.rotation\.[yz]\s*[-+*]?=[^=]|\.quaternion\.(set|copy|setFromEuler)|rotateY\(|\.yaw\s*[-+]?=[^=]|\bshown\b/.test(zpAll) && (zpAll.match(/\.rotation\.set\(/g) || []).length === 1 && /pad\.group\.rotation\.set\(pad\.spec\.pose\.tiltX, pad\.spec\.pose\.tiltY, pad\.spec\.pose\.tiltZ\)/.test(land) && /pad\.group\.rotation\.x = pad\.spec\.pose\.tiltX \+ f\.rx \* FLOAT_RX/.test(land));
t('zp-*.js keep no spin / drag maths of their own (no 0.032, no sensitivities, no smoothstep, no damp)', !/0\.032|0\.0048|0\.0026|0\.00288|0\.00156|u \* u \* \(3 - 2 \* u\)|Math\.exp\(-/.test(strip(['zp-landing.js', 'zp-entrance.js', 'zp-fit.js', 'zp-scene.js', 'zp-font.js'].map((f) => rd('zuniga-philosophy/' + f)).join('\n'))));
t('no motion/ folder and no ../motion import anywhere in the ZP page (the shared module is shared/orbit.js, t640u step 8/12)', !fs.existsSync(path.join(root, 'motion')) && !/motion\/orbit/.test(zpAll));

// ---------- the home is untouched and imports nothing ZP / motion ----------
let head = null;
try { head = execFileSync('git', ['-C', path.join(checksDir, '..'), 'show', 'HEAD:index.html'], { maxBuffer: 1 << 28 }); } catch (e) { head = null; }
t('index.html is byte-identical to HEAD (the home is untouched this round)', !!head && Buffer.compare(head, fs.readFileSync(path.join(root, 'index.html'))) === 0, head ? '' : 'git show HEAD:index.html failed');
t('index.html imports no ZP / motion file (no zuniga-philosophy/, zp-orbit, motion/orbit)', home.length > 0 && !/zp-orbit|motion\/orbit|import[^\n;]*zuniga-philosophy\/|import\(['"][^'"]*zuniga-philosophy/.test(home));

// ---------- numeric: ZP orbit vs the home inline formula ----------
let O = null;
try { O = await import(pathToFileURL(path.join(root, 'zuniga-philosophy/zp-orbit.js')).href); } catch (e) { O = { __err: String(e) }; }
t('zp-orbit.js imports in Node and exports createOrbit / dragOrbit / stepOrbit / orbitOffset / orbitSettled / PITCH_MIN / PITCH_MAX', !O.__err && ['createOrbit', 'dragOrbit', 'stepOrbit', 'orbitOffset', 'orbitSettled'].every((n) => typeof O[n] === 'function') && O.PITCH_MIN === -1.35 && O.PITCH_MAX === 1.45, O.__err || '');
if (!O.__err && typeof O.dragOrbit === 'function' && typeof O.stepOrbit === 'function') {
  // the home's inline formulas, written from the PARSED numbers
  const hs = { showYaw: 0.6, showPitch: 0.55, sYaw: 0.6, sPitch: 0.55, showT: 0 };
  const hdrag = (dx, dy, touch) => { const s = touch ? H.sensT : H.sensM; hs.showYaw -= dx * s * H.gainYaw; hs.showPitch = Math.max(H.pMin, Math.min(H.pMax, hs.showPitch + dy * s * H.gainPitch)); hs.showT = 0; };
  const dmp = (k, dt) => 1 - Math.exp(-k * dt);
  const hstep = (dt) => { hs.showT += dt; if (hs.showT > H.delay) { const u = Math.min(1, (hs.showT - H.delay) / H.ease); hs.showYaw += dt * H.rad * u * u * (3 - 2 * u); } hs.sYaw += (hs.showYaw - hs.sYaw) * dmp(H.dampYaw, dt); hs.sPitch += (hs.showPitch - hs.sPitch) * dmp(H.dampPitch, dt); };
  const z = O.createOrbit({ yaw: 0.6, pitch: 0.55 });
  hdrag(100, 40, true); O.dragOrbit(z, 100, 40, true);
  // step 13 MC: the yaw moves the home amount the OTHER way (mirror about the start yaw 0.6); pitch exactly the home
  const mir = (v) => 1.2 - v;
  t('rightward drag (touch): ZP yaw moves exactly the home amount the other way (yaw += dx*.00288*1.2; home -=), pitch exactly as the home (+= dy*.00288*1.2)', z.yaw > 0.6 && Math.abs(z.yaw - mir(hs.showYaw)) < 1e-12 && Math.abs(z.pitch - hs.showPitch) < 1e-12, (z.yaw - 0.6).toFixed(6) + ' / ' + (hs.showYaw - 0.6).toFixed(6));
  hdrag(-70, -25, false); O.dragOrbit(z, -70, -25, false);
  t('leftward / upward drag (mouse): yaw the home amount the other way, pitch the same as the home', Math.abs(z.yaw - mir(hs.showYaw)) < 1e-12 && Math.abs(z.pitch - hs.showPitch) < 1e-12);
  hdrag(0, 1e6, true); O.dragOrbit(z, 0, 1e6, true); const top = [z.pitch, hs.showPitch]; hdrag(0, -1e7, true); O.dragOrbit(z, 0, -1e7, true);
  t('pitch clamps at 1.45 and -1.35 like the home', top[0] === 1.45 && top[1] === 1.45 && z.pitch === -1.35 && hs.showPitch === -1.35);
  const a = O.createOrbit({ yaw: 0.6, pitch: 0.55 }); Object.assign(hs, { showYaw: 0.6, showPitch: 0.55, sYaw: 0.6, sPitch: 0.55, showT: 0 });
  let worst = 0, any = 0;
  for (let i = 0; i < 600; i++) { hstep(1 / 60); O.stepOrbit(a, 1 / 60, true); worst = Math.max(worst, Math.abs(a.yaw - mir(hs.showYaw)), Math.abs(a.sYaw - mir(hs.sYaw)), Math.abs(a.sPitch - hs.sPitch)); any = a.yaw - 0.6; }
  t('10 s of spin steps = the home inline formula exactly, the other way (step 13 MC: nothing until 3 s, eased 2 s, then 0.032 rad/s; the notebook spin turns yaw DOWN, the home UP)', worst < 1e-12 && any < -0.1, 'worst diff ' + worst + ', yaw ' + any.toFixed(4));
  const still = O.createOrbit({ yaw: 0, pitch: 0 }); for (let i = 0; i < 600; i++) O.stepOrbit(still, 1 / 60, false);
  t('spinning false (reduced motion / entrance): no idle spin', still.yaw === 0);
  const d2 = O.createOrbit({ yaw: 0, pitch: 0 }); for (let i = 0; i < 300; i++) O.stepOrbit(d2, 1 / 60, true); const y0 = d2.yaw; O.dragOrbit(d2, 10, 0, false);
  t('a drag restarts the 3 s spin clock (step 13 MC: the spin had turned yaw down)', y0 < 0 && d2.t === 0);
  // camera position = centre + (sin yaw cos pitch, sin pitch, cos yaw cos pitch) * R, the home's camera.position.set pattern
  // t640u step 12 MC: the shared orbit state is read-only (getters); orbitOffset reads only o.sYaw / o.sPitch, so a plain view-angle object is passed
  const o = { sYaw: 0.7, sPitch: 0.3 }; const R = 50, off = O.orbitOffset(o, R);
  t('orbitOffset = the home camera.position formula', Math.abs(off.x - Math.sin(0.7) * Math.cos(0.3) * R) < 1e-12 && Math.abs(off.y - Math.sin(0.3) * R) < 1e-12 && Math.abs(off.z - Math.cos(0.7) * Math.cos(0.3) * R) < 1e-12);
  const rr = O.createOrbit({ yaw: 0, pitch: 0 }); O.dragOrbit(rr, 100, 0, true); for (let i = 0; i < 120; i++) O.stepOrbit(rr, 1 / 60, false);
  t('rightward drag moves the camera RIGHT around the pad (camera x offset > 0; step 13 MC, Decision 10 screen space): the pad sits on its pivot, so its near face shifts LEFT on screen, the guitar\'s drag-right screen sign -1 (the guitar sits behind the home pivot; checks/t640u-orbit-direction.mjs)', O.orbitOffset(rr, 50).x > 0);
}
console.log((fails ? 'FAIL' : 'PASS') + ' t640u-zp-orbit-mirror' + (fails ? ' (' + fails + ' fails)' : ''));
process.exit(fails ? 1 : 0);
