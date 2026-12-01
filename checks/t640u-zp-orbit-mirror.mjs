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

// ---------- the home's inline numbers (index.html, unmodified) ----------
const home = rd('index.html');
const H = {
  sensT: num(/const SENS_TOUCH = ([\d.]+), SENS_MOUSE = [\d.]+/.exec(home)), sensM: num(/const SENS_TOUCH = [\d.]+, SENS_MOUSE = ([\d.]+)/.exec(home)),
  gainYaw: num(/showYaw -= dx \* s \* ([\d.]+)/.exec(home)), gainPitch: num(/showPitch \+ dy \* s \* ([\d.]+)/.exec(home)),
  pMin: num(/showPitch = Math\.max\((-[\d.]+), Math\.min\(([\d.]+), showPitch \+/.exec(home)), pMax: num(/showPitch = Math\.max\((-[\d.]+), Math\.min\(([\d.]+), showPitch \+/.exec(home), 2),
  rad: num(/AMP9_SPIN = window\.__amp9Spin = \{ homeRadPerSec: ([\d.]+),/.exec(home)), ease: num(/AMP9_SPIN = window\.__amp9Spin = \{[^}]*easeS: ([\d.]+)/.exec(home)),
  delay: num(/showT > ([\d.]+)\) \{ const u = Math\.min\(1, \(showT - ([\d.]+)\) \/ AMP9_SPIN\.easeS\)/.exec(home)),
  delay2: num(/showT > ([\d.]+)\) \{ const u = Math\.min\(1, \(showT - ([\d.]+)\) \/ AMP9_SPIN\.easeS\)/.exec(home), 2),
  dampYaw: num(/sYaw \+= \(showYaw - sYaw\) \* damp\((\d+), dt\)/.exec(home)), dampPitch: num(/sPitch \+= \(showPitch - sPitch\) \* damp\((\d+), dt\)/.exec(home)),
  pos: /camera\.position\.set\(cx \+ Math\.sin\(sYaw\) \* Math\.cos\(sPitch\) \* R, bc\.y \+ Math\.sin\(sPitch\) \* R, cz \+ Math\.cos\(sYaw\) \* Math\.cos\(sPitch\) \* R\)/.test(home),
  spinSign: /showYaw \+= dt \* AMP9_SPIN\.homeRadPerSec \* u \* u \* \(3 - 2 \* u\)/.test(home), dragSign: /showYaw -= dx \* s \* 1\.2; showPitch = Math\.max\(-1\.35, Math\.min\(1\.45, showPitch \+ dy \* s \* 1\.2\)\); showT = 0;/.test(home),
};
t('index.html inline show-orbit parses (SENS .0048 / .0026, gain 1.2, pitch -1.35..1.45, spin 0.032 ease 2, delay 3, damp 12, camera.position pattern)',
  H.sensT === 0.0048 && H.sensM === 0.0026 && H.gainYaw === 1.2 && H.gainPitch === 1.2 && H.pMin === -1.35 && H.pMax === 1.45 && H.rad === 0.032 && H.ease === 2 && H.delay === 3 && H.delay2 === 3
  && H.dampYaw === 12 && H.dampPitch === 12 && H.pos && H.spinSign && H.dragSign, JSON.stringify(H));

// ---------- the ZP mirror ----------
const orbSrc = rd('zuniga-philosophy/zp-orbit.js'), orbCode = strip(orbSrc);
t('zuniga-philosophy/zp-orbit.js exists, has the mirror header, and is pure (no import, THREE, document, window)',
  orbSrc.length > 0 && /Mirror of the home guitar's inline show-orbit/.test(orbSrc) && !/\bimport\b|THREE|\bdocument\b|\bwindow\b|globalThis|requestAnimationFrame/.test(orbCode));
const Z = {
  sensT: num(/SENS_TOUCH = ([\d.]+), SENS_MOUSE = [\d.]+/.exec(orbCode)), sensM: num(/SENS_TOUCH = [\d.]+, SENS_MOUSE = ([\d.]+)/.exec(orbCode)),
  gainYaw: num(/o\.yaw -= dx \* s \* ([\d.]+)/.exec(orbCode)), gainPitch: num(/o\.pitch \+ dy \* s \* ([\d.]+)/.exec(orbCode)),
  pMin: num(/PITCH_MIN = (-[\d.]+), PITCH_MAX = ([\d.]+)/.exec(orbCode)), pMax: num(/PITCH_MIN = (-[\d.]+), PITCH_MAX = ([\d.]+)/.exec(orbCode), 2),
  clampSign: /o\.pitch = Math\.max\(PITCH_MIN, Math\.min\(PITCH_MAX, o\.pitch \+ dy \* s/.test(orbCode),
  rad: num(/HOME_RAD_PER_SEC = ([\d.]+)/.exec(orbCode)), ease: num(/EASE_S = ([\d.]+)/.exec(orbCode)), delay: num(/DELAY_S = ([\d.]+)/.exec(orbCode)),
  spinSign: /o\.yaw \+= dt \* HOME_RAD_PER_SEC \* u \* u \* \(3 - 2 \* u\)/.test(orbCode) && /o\.t > DELAY_S/.test(orbCode) && /\(o\.t - DELAY_S\) \/ EASE_S/.test(orbCode),
  dampYaw: num(/o\.sYaw \+= \(o\.yaw - o\.sYaw\) \* damp\((\d+), dt\)/.exec(orbCode)), dampPitch: num(/o\.sPitch \+= \(o\.pitch - o\.sPitch\) \* damp\((\d+), dt\)/.exec(orbCode)),
  pos: /x: Math\.sin\(o\.sYaw\) \* Math\.cos\(o\.sPitch\) \* R, y: Math\.sin\(o\.sPitch\) \* R, z: Math\.cos\(o\.sYaw\) \* Math\.cos\(o\.sPitch\) \* R/.test(orbCode),
  dragSign: /o\.yaw -= dx \* s \* 1\.2;/.test(orbCode) && /o\.t = 0/.test(orbCode),
};
t('zp-orbit.js uses exactly the home values (touch / mouse sens, 1.2 gain on yaw AND pitch, -1.35..1.45 clamp, 0.032 rad/s, 2 s ease, 3 s delay, damp 12)',
  Z.sensT === H.sensT && Z.sensM === H.sensM && Z.gainYaw === H.gainYaw && Z.gainPitch === H.gainPitch && Z.pMin === H.pMin && Z.pMax === H.pMax && Z.clampSign
  && Z.rad === H.rad && Z.ease === H.ease && Z.delay === H.delay && Z.dampYaw === H.dampYaw && Z.dampPitch === H.dampPitch, JSON.stringify(Z));
t('zp-orbit.js uses the home SIGNS: yaw -= dx (rightward drag), pitch += dy, spin yaw += (smoothstep), camera = centre + (sin yaw cos pitch, sin pitch, cos yaw cos pitch) * R',
  Z.dragSign && Z.spinSign && Z.pos && H.dragSign && H.spinSign && H.pos);

// ---------- wiring in the ZP page ----------
const land = strip(rd('zuniga-philosophy/zp-landing.js'));
const zpAll = ['zp-landing.js', 'zp-entrance.js', 'zp-fit.js', 'zp-scene.js', 'zp-font.js'].map((f) => strip(rd('zuniga-philosophy/' + f))).join('\n');
t('zp-landing.js imports ./zp-orbit.js by a caught dynamic import (own failure domain) and drives it with dragOrbit / stepOrbit / orbitOffset',
  /import\('\.\/zp-orbit\.js'\)\.catch\(/.test(land) && /M\.dragOrbit\(orb, dx, dy,/.test(land) && /M\.stepOrbit\(orb, /.test(land) && /M\.orbitOffset\(orb, /.test(land));
t('failure isolation: drag / step / offset are in try/catch with a static-pose fallback', /try \{ M\.dragOrbit/.test(land) && /try \{ M\.stepOrbit/.test(land) && /try \{ off = M\.orbitOffset/.test(land) && /motionFailed/.test(land) && /if \(!off\) off = \{/.test(land));
t('the CAMERA orbits: camera.position = pad centre + orbitOffset, then lookAt the pad centre', /camera\.position\.set\(t\[0\] \+ off\.x, t\[1\] \+ off\.y, t\[2\] \+ off\.z\)/.test(land) && /camera\.lookAt\(t\[0\], t\[1\], t\[2\]\)/.test(land));
t('the ZP pad is never rotated by drag or spin (no rotation.y / .z / quaternion / yaw writes in zp-*.js; the only rotation writes are the fixed tilt pose set once and the tiny float tilt rotation.x)',
  !/\.rotation\.[yz]\s*[-+*]?=[^=]|\.quaternion\.(set|copy|setFromEuler)|rotateY\(|\.yaw\s*[-+]?=[^=]|\bshown\b/.test(zpAll) && (zpAll.match(/\.rotation\.set\(/g) || []).length === 1 && /pad\.group\.rotation\.set\(pad\.spec\.pose\.tiltX, pad\.spec\.pose\.tiltY, pad\.spec\.pose\.tiltZ\)/.test(land) && /pad\.group\.rotation\.x = pad\.spec\.pose\.tiltX \+ f\.rx \* FLOAT_RX/.test(land));
t('zp-*.js keep no spin / drag maths of their own (no 0.032, no sensitivities, no smoothstep, no damp)', !/0\.032|0\.0048|0\.0026|u \* u \* \(3 - 2 \* u\)|Math\.exp\(-/.test(strip(['zp-landing.js', 'zp-entrance.js', 'zp-fit.js', 'zp-scene.js', 'zp-font.js'].map((f) => rd('zuniga-philosophy/' + f)).join('\n'))));
t('no motion/ folder and no ../motion import anywhere in the ZP page (the shared module is WB-42)', !fs.existsSync(path.join(root, 'motion')) && !/motion\/orbit/.test(zpAll));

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
  t('rightward drag (touch): ZP yaw / pitch move exactly as the home (yaw -= dx*.0048*1.2, pitch += dy*.0048*1.2)', z.yaw < 0.6 && Math.abs(z.yaw - hs.showYaw) < 1e-12 && Math.abs(z.pitch - hs.showPitch) < 1e-12, (z.yaw - 0.6).toFixed(6) + ' / ' + (hs.showYaw - 0.6).toFixed(6));
  hdrag(-70, -25, false); O.dragOrbit(z, -70, -25, false);
  t('leftward / upward drag (mouse): same as the home', Math.abs(z.yaw - hs.showYaw) < 1e-12 && Math.abs(z.pitch - hs.showPitch) < 1e-12);
  hdrag(0, 1e6, true); O.dragOrbit(z, 0, 1e6, true); const top = [z.pitch, hs.showPitch]; hdrag(0, -1e7, true); O.dragOrbit(z, 0, -1e7, true);
  t('pitch clamps at 1.45 and -1.35 like the home', top[0] === 1.45 && top[1] === 1.45 && z.pitch === -1.35 && hs.showPitch === -1.35);
  const a = O.createOrbit({ yaw: 0.6, pitch: 0.55 }); Object.assign(hs, { showYaw: 0.6, showPitch: 0.55, sYaw: 0.6, sPitch: 0.55, showT: 0 });
  let worst = 0, any = 0;
  for (let i = 0; i < 600; i++) { hstep(1 / 60); O.stepOrbit(a, 1 / 60, true); worst = Math.max(worst, Math.abs(a.yaw - hs.showYaw), Math.abs(a.sYaw - hs.sYaw), Math.abs(a.sPitch - hs.sPitch)); any = a.yaw - 0.6; }
  t('10 s of spin steps = the home inline formula exactly (nothing until 3 s, eased 2 s, then 0.032 rad/s; spin turns yaw UP)', worst < 1e-12 && any > 0.1, 'worst diff ' + worst + ', yaw +' + any.toFixed(4));
  const still = O.createOrbit({ yaw: 0, pitch: 0 }); for (let i = 0; i < 600; i++) O.stepOrbit(still, 1 / 60, false);
  t('spinning false (reduced motion / entrance): no idle spin', still.yaw === 0);
  const d2 = O.createOrbit({ yaw: 0, pitch: 0 }); for (let i = 0; i < 300; i++) O.stepOrbit(d2, 1 / 60, true); const y0 = d2.yaw; O.dragOrbit(d2, 10, 0, false);
  t('a drag restarts the 3 s spin clock', y0 > 0 && d2.t === 0);
  // camera position = centre + (sin yaw cos pitch, sin pitch, cos yaw cos pitch) * R, the home's camera.position.set pattern
  const o = O.createOrbit({ yaw: 0, pitch: 0 }); o.sYaw = 0.7; o.sPitch = 0.3; const R = 50, off = O.orbitOffset(o, R);
  t('orbitOffset = the home camera.position formula', Math.abs(off.x - Math.sin(0.7) * Math.cos(0.3) * R) < 1e-12 && Math.abs(off.y - Math.sin(0.3) * R) < 1e-12 && Math.abs(off.z - Math.cos(0.7) * Math.cos(0.3) * R) < 1e-12);
  const rr = O.createOrbit({ yaw: 0, pitch: 0 }); O.dragOrbit(rr, 100, 0, true); for (let i = 0; i < 120; i++) O.stepOrbit(rr, 1 / 60, false);
  t('rightward drag moves the camera LEFT around the pad (camera x offset < 0), so the pad appears to turn right with the finger, like the guitar', O.orbitOffset(rr, 50).x < 0);
}
console.log((fails ? 'FAIL' : 'PASS') + ' t640u-zp-orbit-mirror' + (fails ? ' (' + fails + ' fails)' : ''));
process.exit(fails ? 1 : 0);
