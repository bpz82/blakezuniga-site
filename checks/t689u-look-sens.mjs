// t689u-look-sens (Blake t689u, Dec 2 2026: "turn down the sensitivity 2 or 3 notches ... the actual look around"; ported t967u):
// the look-around (home orbit drag, guitar walker look, amp walker look) is 0.6x as sensitive as before, and ONE file owns the numbers.
//   (a) amp walker: the REAL amp13/amp-walk.js in Node (stub renderer element + window capturing the listeners, stub handle like
//       t641u-amp-walk-tilt). A touch drag and a mouse drag of N px: the camera yaw change and the pitch change per pixel are 0.6x of
//       what the SAME drag gave in the base tree (git archive of BASE_REF, or T689U_BASE_TREE), ratio 0.6 within RATIO_TOL.
//   (b) index.html lookBy: the REAL inline function lookBy + the SENS_* line are cut out of index.html (and out of the base tree's
//       index.html) and run with stub state: the home orbit drag (showYaw/showPitch) and the walker look (P.yaw/P.pitch) per pixel are
//       0.6x of the base, for touch and mouse. The 1.2 orbit factor and the pitch clamps are unchanged (same ratio, same clamp).
//   (c) one value, one file: a temp copy of the tree with shared/look-sens.js changed (x2) makes BOTH readers (amp walker, lookBy)
//       follow (ratio 2 vs the real tree); and no reader file carries the sensitivity numbers (old or new) as a literal.
// No browser. 'three' via THREE_MODULE or /workspace/website/check-deps/node_modules/three/build/three.module.js (missing -> ENV, exit 2).
// Env: BASE_REF (default 1e80911), T689U_BASE_TREE or --base DIR (a directory holding the pre-change tree; default: git archive of BASE_REF from
// the tree this check lives in). Exits nonzero on fail.
// Evidence: before: checks/logs/t689u-look-sens-before.log (run in a git-archive extract of 681e7bc with this check copied in, base = 1e80911 -> FAIL on the amp10 gap; the first before run, on 1e80911, failed 15 assertions)
//           after:  checks/logs/t689u-look-sens-after.log (-> PASS)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THREE_PATH = process.env.THREE_MODULE || '/workspace/website/check-deps/node_modules/three/build/three.module.js';
if (!fs.existsSync(THREE_PATH)) { console.log('ENV three not found: ' + THREE_PATH); process.exit(2); }
const threeUrl = pathToFileURL(THREE_PATH).href;
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, n) {
  if (s === 'three') return { url: ${JSON.stringify(threeUrl)}, shortCircuit: true };
  return n(s, c);
}`));

const BASE_REF = process.env.BASE_REF || '1e80911';
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 't689u-'));
let baseTree = process.env.T689U_BASE_TREE || (process.argv.indexOf('--base') > 0 ? path.resolve(process.argv[process.argv.indexOf('--base') + 1]) : '');
if (!baseTree) {
  baseTree = path.join(tmpRoot, 'base'); fs.mkdirSync(baseTree);
  try {
    const tar = execFileSync('git', ['-C', root, 'archive', BASE_REF, 'index.html', 'amp13/amp-walk.js', 'amp10/amp-walk.js', 'shared'], { maxBuffer: 1 << 28 });
    fs.writeFileSync(path.join(tmpRoot, 'base.tar'), tar);
    execFileSync('tar', ['-xf', path.join(tmpRoot, 'base.tar'), '-C', baseTree]);
  } catch (e) { console.log('ENV cannot git-archive ' + BASE_REF + ': ' + String(e.message).split('\n')[0]); process.exit(2); }
}
// (c) temp copy of the tree with the shared number doubled
const dblTree = path.join(tmpRoot, 'dbl');
fs.mkdirSync(path.join(dblTree, 'amp13'), { recursive: true }); fs.mkdirSync(path.join(dblTree, 'amp10')); fs.mkdirSync(path.join(dblTree, 'shared'));
fs.copyFileSync(path.join(root, 'amp13/amp-walk.js'), path.join(dblTree, 'amp13/amp-walk.js'));
fs.copyFileSync(path.join(root, 'amp10/amp-walk.js'), path.join(dblTree, 'amp10/amp-walk.js'));
fs.copyFileSync(path.join(root, 'index.html'), path.join(dblTree, 'index.html'));
for (const f of fs.readdirSync(path.join(root, 'shared'))) if (f.endsWith('.js')) fs.copyFileSync(path.join(root, 'shared', f), path.join(dblTree, 'shared', f));
const lsPath = path.join(dblTree, 'shared/look-sens.js');
const lsSrc = fs.existsSync(lsPath) ? fs.readFileSync(lsPath, 'utf8') : '';
if (lsSrc) fs.writeFileSync(lsPath, lsSrc.replace(/(touch|mouse):\s*(\.?\d*\.?\d+)/g, (m, k, v) => `${k}: ${(+v) * 2}`));

const RATIO_TOL = 1e-5;   // amp walker: the walk damps yaw/pitch until the remainder is < 1e-6 rad, so the measured angle is exact to ~1e-6 of ~0.3 rad
const LOOKBY_TOL = 1e-9;

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; return c; };
const f = (x, n = 6) => (+x).toFixed(n);

// ---------- (a) the real amp walker ----------
const noop = () => {};
const elStub = () => ({ id: '', style: {}, classList: { add: noop, remove: noop }, setAttribute: noop, appendChild: noop, addEventListener: noop, removeEventListener: noop, querySelector: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100 }), remove: noop, isConnected: true, setPointerCapture: noop, releasePointerCapture: noop, hasPointerCapture: () => false });
const winL = {}, canL = {};
globalThis.window = { addEventListener: (t, fn) => (winL[t] ||= []).push(fn), removeEventListener: noop, matchMedia: () => ({ matches: false }) };
globalThis.matchMedia = window.matchMedia;
globalThis.document = { body: elStub(), getElementById: () => null, createElement: elStub, addEventListener: noop, removeEventListener: noop, activeElement: null, hidden: false, pointerLockElement: null };

const THREE = await import('three');
const amp = await import(pathToFileURL(path.join(root, 'amp13/amp.js')).href);
const box = amp.ampWalkBox();
const D2R = Math.PI / 180;

async function ampLook(tree, type, dxTotal, dyTotal, walkerRel = 'amp13/amp-walk.js') {
  const mod = await import(pathToFileURL(path.join(tree, walkerRel)).href);
  for (const k of Object.keys(winL)) delete winL[k];
  for (const k of Object.keys(canL)) delete canL[k];
  const el = Object.assign(elStub(), { addEventListener: (t, fn) => (canL[t] ||= []).push(fn) });
  const rootObj = new THREE.Object3D(); rootObj.scale.setScalar(3); rootObj.rotation.y = 30 * D2R; rootObj.position.set(5, 0, -3);
  const cab = new THREE.Object3D(); rootObj.add(cab); rootObj.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(50, 390 / 844, 0.1, 1000);
  const part = new THREE.Object3D(); cab.add(part);
  part.userData.amp8HandleCollider = { centre: [0, (box.yMax + box.handle.topY) / 2, 0], half: [box.handle.halfX, (box.handle.topY - box.yMax) / 2, box.handle.halfZ] };
  const handle = { object3d: rootObj, cabinet: cab, handlePart: part, exploring: true, exit: noop };
  const w = mod.createAmpWalk({ handle, camera, renderer: { domElement: el }, THREE, box });
  w.enter({}); handle.walk.place('top', 0.5, 0.5, 0);
  const settle = () => { for (let i = 0; i < 240; i++) w.tick(1 / 60, camera); };
  settle();
  const yawOf = () => { const d = new THREE.Vector3(); camera.getWorldDirection(d); return Math.atan2(d.x, d.z); };
  const y0 = yawOf(), p0 = handle.walk.state().pitch;
  const ev = (o) => Object.assign({ pointerId: 1, pointerType: type, clientX: 100, clientY: 100, cancelable: false, preventDefault: noop, target: null }, o);
  for (const fn of canL.pointerdown || []) fn(ev({}));
  const steps = 10;
  for (let i = 1; i <= steps; i++) for (const fn of winL.pointermove || []) fn(ev({ clientX: 100 + dxTotal * i / steps, clientY: 100 + dyTotal * i / steps }));
  settle();
  let dy = yawOf() - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  const out = { yaw: dy, pitch: handle.walk.state().pitch - p0 };
  w.dispose();
  return out;
}

const NPX = 100, NPY = 40;
const WALKERS = ['amp13/amp-walk.js', 'amp10/amp-walk.js'];   // amp10 is the legacy /amp10/ page (still reachable, pending delete): same createAmpWalk API, driven the same way
const ampRes = {};
for (const wk of WALKERS) for (const type of ['touch', 'mouse']) {
  const base = await ampLook(baseTree, type, NPX, NPY, wk);
  const cur = await ampLook(root, type, NPX, NPY, wk);
  const dbl = await ampLook(dblTree, type, NPX, NPY, wk);
  ampRes[wk + ' ' + type] = { base, cur, dbl };
  const ry = cur.yaw / base.yaw, rp = cur.pitch / base.pitch;
  console.log(`  ${wk} ${type}: ${NPX}px yaw base ${f(base.yaw)} now ${f(cur.yaw)} (x${f(ry, 9)}); ${NPY}px pitch base ${f(base.pitch)} now ${f(cur.pitch)} (x${f(rp, 9)})`);
  ok(Number.isFinite(ry) && Math.abs(ry - 0.6) <= RATIO_TOL, `(a) ${wk} ${type} drag: yaw per pixel is 0.6x of the base (ratio ${f(ry, 9)}, tol ${RATIO_TOL})`);
  ok(Number.isFinite(rp) && Math.abs(rp - 0.6) <= RATIO_TOL, `(a) ${wk} ${type} drag: pitch per pixel is 0.6x of the base (ratio ${f(rp, 9)}, tol ${RATIO_TOL})`);
  ok(base.yaw * cur.yaw > 0 && base.pitch * cur.pitch > 0, `(a) ${wk} ${type} drag: same direction as the base`);
}
for (const wk of WALKERS) {   // and by source, so a walker cannot pass the behaviour test while still carrying a literal or its own copy
  const src = fs.readFileSync(path.join(root, wk), 'utf8');
  ok(/import \{ LOOK_SENS \} from '\.\.\/shared\/look-sens\.js'/.test(src) && /SENS_TOUCH:\s*LOOK_SENS\.touch/.test(src) && /SENS_MOUSE:\s*LOOK_SENS\.mouse/.test(src), `(a) ${wk} imports LOOK_SENS from ../shared/look-sens.js and GUITAR_WALK.SENS_* read it`);
}

// ---------- (b) the real inline lookBy in index.html ----------
function cutLookBy(tree) {
  const src = fs.readFileSync(path.join(tree, 'index.html'), 'utf8');
  const sens = src.match(/^const SENS_TOUCH[^\n]*$/m);
  const lb = src.match(/^function lookBy\(dx, dy, touch\) \{[\s\S]*?\n\}\n/m);
  return { sens: sens && sens[0], lookBy: lb && lb[0], src };
}
async function lookByRun(tree, mode, touch, dx, dy) {
  const c = cutLookBy(tree);
  if (!c.sens || !c.lookBy) throw new Error('index.html lookBy / SENS_ line not found in ' + tree);
  const lsFile = path.join(tree, 'shared/look-sens.js');
  const ls = fs.existsSync(lsFile) ? (await import(pathToFileURL(lsFile).href)).default : undefined;
  const body = `${c.sens}\n${c.lookBy}\nlookBy(${dx}, ${dy}, ${touch});\nreturn mode === 'walk' ? { yaw: P.yaw, pitch: P.pitch } : { yaw: showYaw, pitch: showPitch };`;
  const al = (c.src.match(/^import ([A-Za-z_$][\w$]*) from '\.\/shared\/look-sens\.js';$/m) || [])[1] || 'L';
  return new Function(al, 'document', 'mode', 'FLY', 'P', 'showYaw', 'showPitch', 'showT', body)(ls, { body: { dataset: { mode: 'guitar' } } }, mode, { active: false }, { yaw: 0, pitch: 0 }, 0, 0, 0);
}
for (const mode of ['show', 'walk']) for (const touch of [true, false]) {
  const base = await lookByRun(baseTree, mode, touch, 100, 40);
  const cur = await lookByRun(root, mode, touch, 100, 40);
  const ry = cur.yaw / base.yaw, rp = cur.pitch / base.pitch;
  ok(Math.abs(ry - 0.6) <= LOOKBY_TOL && Math.abs(rp - 0.6) <= LOOKBY_TOL, `(b) index.html lookBy ${mode === 'walk' ? 'walker look' : 'home orbit drag'} ${touch ? 'touch' : 'mouse'}: yaw x${f(ry, 12)}, pitch x${f(rp, 12)} of the base (0.6 +- ${LOOKBY_TOL})`);
  const bc = await lookByRun(baseTree, mode, touch, 100, 100000), cc = await lookByRun(root, mode, touch, 100, 100000);
  ok(bc.pitch === cc.pitch, `(b) ${mode} ${touch ? 'touch' : 'mouse'}: pitch clamp unchanged (${f(bc.pitch, 3)} -> ${f(cc.pitch, 3)})`);
}
{ const c = cutLookBy(root);
  const im = c.src.match(/^import ([A-Za-z_$][\w$]*) from '\.\/shared\/look-sens\.js';$/m), al = im && im[1];
  ok(c.sens && al && new RegExp('^const SENS_TOUCH = ' + al.replace(/\$/g, '\\$') + '\\.touch, SENS_MOUSE = ' + al.replace(/\$/g, '\\$') + '\\.mouse;').test(c.sens), `(b) index.html reads SENS_* from the shared module via import alias ${al}: ${c.sens && c.sens.slice(0, 70)}`);
}
// (e) every inline <script type="module"> of index.html parses (an alias colliding with a top-level const is a SyntaxError, which nothing else here would see),
// and the import alias is not otherwise declared in the module script that holds the import.
{ const src = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const re = /<script type="module">([\s\S]*?)<\/script>/g; let m, n = 0; const tmpDir = path.join(process.cwd(), '.parse-tmp', 'e-' + process.pid);
  fs.mkdirSync(tmpDir, { recursive: true });
  const al = (src.match(/^import ([A-Za-z_$][\w$]*) from '\.\/shared\/look-sens\.js';$/m) || [])[1];
  while ((m = re.exec(src))) {
    n++; const fp = path.join(tmpDir, 'mod' + n + '.mjs'); fs.writeFileSync(fp, m[1]);
    let err = '';
    try { execFileSync(process.execPath, ['--check', fp], { stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { err = String(e.stderr || e.message).split('\n').find(l => /Error/.test(l)) || 'node --check failed'; }
    ok(!err, `(e) index.html inline module script #${n} (${m[1].length} bytes${/lookBy/.test(m[1]) ? ', holds lookBy' : ''}) parses${err ? ': ' + err : ''}`);
    if (al && m[1].includes("from './shared/look-sens.js'")) {
      const decl = new RegExp('(?:\\b(?:const|let|var|function|class)\\s+' + al.replace(/\$/g, '\\$') + '(?![\\w$])|[,]\\s*' + al.replace(/\$/g, '\\$') + '\\s*=)', 'g');
      ok(!decl.test(m[1]), `(e) the alias ${al} is not otherwise declared (const/let/var/function/class/comma-list) in the module script that imports look-sens`);
    }
  }
  ok(n >= 1, `(e) found ${n} inline module scripts`);
  fs.rmSync(tmpDir, { recursive: true, force: true }); try { fs.rmdirSync(path.join(process.cwd(), '.parse-tmp')); } catch {}   // only our own dir; the parent goes if empty
}

// ---------- (c) one value, one file ----------
for (const wk of WALKERS) for (const type of ['touch', 'mouse']) {
  const r = ampRes[wk + ' ' + type], ry = r.dbl.yaw / r.cur.yaw;
  ok(Math.abs(ry - 2) <= RATIO_TOL, `(c) ${wk} ${type} follows the shared module (number x2 in a temp copy -> yaw x${f(ry, 9)})`);
}
for (const touch of [true, false]) {
  const cur = await lookByRun(root, 'show', touch, 100, 40), dbl = await lookByRun(dblTree, 'show', touch, 100, 40);
  ok(Math.abs(dbl.yaw / cur.yaw - 2) <= LOOKBY_TOL, `(c) index.html lookBy ${touch ? 'touch' : 'mouse'} follows the shared module (x${f(dbl.yaw / cur.yaw, 12)} for a doubled number)`);
}
{ // (c) whole-tree scan. Walk every file under the tree root except .git, node_modules, vendor dirs, and checks/ (the checks and their logs
  // legitimately name the old numbers). Skip binaries (NUL byte in the first 8 KB) and files over 5 MB. A hit is a standalone numeric token
  // .0048 / 0.0048 / .0026 / 0.0026: not preceded by a digit or '.', not followed by a digit (so 1.0048, 0.00481, 10.0026 do NOT match), i.e. the
  // exact old SENS_TOUCH / SENS_MOUSE literals, in any file type (js, html, css, json, md ...). The new literals (.00288 / .00156) may live only in shared/look-sens.js.
  const OLD_RE = /(?<![\d.])0?\.(?:0048|0026)(?!\d)/g, NEW_RE = /(?<![\d.])0?\.(?:00288|00156)(?!\d)/g;
  const SKIP = new Set(['.git', 'node_modules', 'vendor', 'checks']);
  const oldHits = [], newHits = []; let nFiles = 0;
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isSymbolicLink()) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(p); continue; }
    if (!e.isFile() || fs.statSync(p).size > 5e6) continue;
    const buf = fs.readFileSync(p); if (buf.subarray(0, 8192).includes(0)) continue;
    nFiles++;
    const rel = path.relative(root, p), lines = buf.toString('utf8').split('\n');
    lines.forEach((ln, i) => { if (OLD_RE.test(ln)) oldHits.push(`${rel}:${i + 1}`); OLD_RE.lastIndex = 0; if (rel !== 'shared/look-sens.js' && NEW_RE.test(ln)) newHits.push(`${rel}:${i + 1}`); NEW_RE.lastIndex = 0; });
  } };
  walk(root);
  ok(nFiles > 20, `(c) tree scan looked at ${nFiles} text files (sanity: > 20)`);
  ok(oldHits.length === 0, `(c) the pre-change literals (.0048 / .0026) are in no non-check, non-vendor file of the tree${oldHits.length ? ': ' + oldHits.join(', ') : ''}`);
  ok(newHits.length === 0, `(c) the new literals (.00288 / .00156) are in no file but shared/look-sens.js${newHits.length ? ': ' + newHits.join(', ') : ''}`);
  const lsRoot = path.join(root, 'shared/look-sens.js');
  const newNums = [...(fs.existsSync(lsRoot) ? fs.readFileSync(lsRoot, 'utf8') : '').matchAll(/(?:touch|mouse):\s*(\.?\d*\.?\d+)/g)].map(m => m[1]);
  ok(newNums.join() === '.00288,.00156', `(c) shared/look-sens.js holds the two new numbers (${newNums.join(', ')})`);
}

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log(fails ? `FAIL t689u-look-sens: ${fails} assertion(s) failed` : 'PASS t689u-look-sens');
process.exit(fails ? 1 : 0);
