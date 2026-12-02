#!/usr/bin/env node
// t640u step 12 plant runner for checks/t640u-zp-adopts-shared.mjs (checks only, never shipped). Copies this tree (no .git, no
// checks/logs) to module-system-notes/build-t640u/step12-plants-copy (beside the clean af8164b copy; the worktree is untouched),
// applies one planted edit at a time (restoring the file after each), runs the check with --root <copy> (the snapshot is always
// this worktree's checks/t640u-zp-snapshot-af8164b.json) and prints its ok / FAIL lines. Each plant states which lines must FAIL;
// exit 1 if any expectation is not met.
// usage: node checks/t640u-zp-adopts-shared-plants.mjs [--clean <af8164b copy>] > checks/logs/t640u-zp-adopts-shared-step12-plants.log
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const NOTES = '/workspace/website/module-system-notes/build-t640u';
const CLEAN = argv.includes('--clean') ? path.resolve(argv[argv.indexOf('--clean') + 1]) : path.join(NOTES, 'step12-head-af8164b');
const W = path.join(NOTES, 'step12-plants-copy');
fs.rmSync(W, { recursive: true, force: true });
fs.cpSync(SRC, W, { recursive: true, filter: (s) => !s.includes(`${path.sep}.git`) && !s.includes(`${path.sep}node_modules`) && !s.includes(`${path.sep}checks${path.sep}logs`) });
console.log(`# ${new Date().toISOString()} t640u step 12 plants for t640u-zp-adopts-shared. Copy: ${W} (edited files restored per plant). Worktree untouched. Clean af8164b copy (P2 source): ${CLEAN}`);

const run = (browser) => {
  const r = spawnSync(process.execPath, [path.join(HERE, 't640u-zp-adopts-shared.mjs'), '--root', W, ...(browser ? [] : ['--no-browser'])], { encoding: 'utf8', timeout: 600000, maxBuffer: 1 << 26 });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
};
const edit = (rel, fn) => { const p = path.join(W, rel), was = fs.existsSync(p) ? fs.readFileSync(p) : null; const now = fn(was == null ? null : was.toString('utf8'));
  if (now === null) fs.rmSync(p, { force: true }); else { if (now === (was && was.toString('utf8'))) throw new Error(`stale plant: ${rel} unchanged`); fs.writeFileSync(p, now); }
  return () => { if (was == null) fs.rmSync(p, { force: true }); else fs.writeFileSync(p, was); }; };
const swap = (from, to) => (s) => { if (!s || !s.includes(from)) throw new Error(`stale plant: "${from}" not found`); return s.replace(from, to); };

const plants = [
  ['P0. control: copy unmodified, Node half (expect PASS)', null, null, false, []],
  ['P1. zuniga-philosophy/notebook.skin.js missing (expect (A) manifest + MODELS row FAIL; the page cannot boot -> (B) FAIL)', 'zuniga-philosophy/notebook.skin.js', () => null, false,
    [/^FAIL \(A\) zuniga-philosophy\/notebook\.skin\.js default-exports/m, /^FAIL \(A\) shared\/models\.js MODELS has the notebook row/m, /^FAIL \(B phone\) page boots/m]],
  ['P2. zp-scene.js not calling shared/stage.js: the af8164b own-stage mirror restored (expect (A) wrapper rows FAIL)', 'zuniga-philosophy/zp-scene.js', () => fs.readFileSync(path.join(CLEAN, 'zuniga-philosophy/zp-scene.js'), 'utf8'), false,
    [/^FAIL \(A\) zp-scene\.js calls shared\/stage\.js setupStage/m, /^FAIL \(A\) zp-scene\.js is a thin wrapper/m]],
  // t640u step 13 MC: the correct config is now frame 'object' (Decision 10), so the sign drift is the reverse: back to frame 'camera'
  // (the af8164b signs). The (C) margin sign rows are dropped (logged only; checks/t640u-orbit-direction.mjs is the screen-space proof).
  ["P3. sign drift: zp-orbit.js NOTEBOOK_ORBIT frame 'camera' (the af8164b signs) (expect (A) orbit row and (B) frames FAIL)", 'zuniga-philosophy/zp-orbit.js',
    swap("Object.freeze({ ...GUITAR_ORBIT, frame: 'object' })", "Object.freeze({ ...GUITAR_ORBIT, frame: 'camera' })"), false,
    [/^FAIL \(A\) zp-orbit\.js = shared\/orbit\.js createOrbit/m, /^FAIL \(B phone\) \d+ fixed-dt frames/m, /^FAIL \(B desktop\) \d+ fixed-dt frames/m]],
  ['P4. look drift: shared/stage.js toneMappingExposure 1.08 -> 1.12 (expect (C) pixel sha256 FAIL at 393 and 1280)', 'shared/stage.js',
    swap('renderer.toneMappingExposure = 1.08;', 'renderer.toneMappingExposure = 1.12;'), true,
    [/^FAIL \(C 393\) WebGL canvas pixels/m, /^FAIL \(C 1280\) WebGL canvas pixels/m]],
];
let bad = 0;
for (const [name, rel, fn, browser, expect] of plants) {
  console.log(`\n## ${name}`);
  let restore = () => {};
  try { if (rel) restore = edit(rel, fn); } catch (e) { console.log(`  STALE ${e.message}`); bad++; continue; }
  const r = run(browser);
  restore();
  for (const l of r.out.split('\n').filter((l) => /^(ok|FAIL|PASS)|^\s+\(C/.test(l))) console.log('  ' + l.slice(0, 260));
  const met = expect.length === 0 ? r.code === 0 : (r.code !== 0 && expect.every((re) => re.test(r.out)));
  const missing = expect.filter((re) => !re.test(r.out)).map(String);
  console.log(`  => exit ${r.code}; expectation ${met ? 'MET' : 'NOT MET'}${missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''}`);
  if (!met) bad++;
}
fs.rmSync(W, { recursive: true, force: true });
console.log(`\n${bad ? 'FAIL' : 'PASS'} t640u-zp-adopts-shared plants (${plants.length} incl. control${bad ? `, ${bad} not met` : ''})`);
process.exit(bad ? 1 : 0);
