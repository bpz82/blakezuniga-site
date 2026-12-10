// t857u-early-compile-isolation (perf3 experiment): the early shader-link start (boot-warm.js earlyCompile) must never break or delay the boot.
// Browser-free: runs boot-warm.js's real earlyCompile against a mocked renderer and the REAL two boot lines from index.html (extracted) in an async fn.
// Proves: (b) without KHR_parallel_shader_compile earlyCompile is a strict no-op; (a) with it each distinct entry compiles into a render target identical to the
// composer's (cache-hit precondition) and the previous target is restored; (c) a throwing compile, a throwing early compile or a FAILED dynamic import
// (404/offline/parse error) still reaches the next boot statement (BOOT.ready path), and BW.warmEntries sits inside bootFinish's try/catch.
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const BW = await import(pathToFileURL(path.join(root, 'boot-warm.js')).href);
const mutate = process.argv.includes('--mutate-catch');   // negative control only: remove the catch, the check must go red
let bad = 0; const t = (name, ok, extra = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!ok) bad++; };

// ---- mocks
class RT { constructor(w, h, o) { this.w = w; this.h = h; this.o = o; this.samples = o?.samples ?? 0; this.depthBuffer = o?.depthBuffer; this.stencilBuffer = o?.stencilBuffer; this.texture = { type: o?.type, format: o?.format, colorSpace: o?.colorSpace }; this.disposed = false; } dispose() { this.disposed = true; } }
const mkScene = (ext, compileThrows) => {
  const log = { compiles: 0, sets: [], rts: [] }; let cur = null;
  const renderer = { extensions: { has: (n) => ext && n === 'KHR_parallel_shader_compile' }, getRenderTarget: () => cur, setRenderTarget: (r) => { cur = r; log.sets.push(r); if (r) log.rts.push(r); }, compile: () => { log.compiles++; if (compileThrows) throw new Error('boom'); } };
  const mesh = (n, vis = true) => ({ isMesh: true, name: n, visible: vis, parent: null, geometry: { attributes: { position: 1 }, index: null }, material: { uuid: n }, receiveShadow: true });
  const scene = { children: [], traverse(f) { f(scene); for (const c of scene.children) f(c); } };
  const G = { visible: false, parent: scene }; const a = mesh('a'), b = mesh('b'); a.parent = G; b.parent = G; scene.children.push(a, b);
  const rt1 = new RT(8, 8, { type: 1016, format: 1023, samples: 2, depthBuffer: true, stencilBuffer: false, colorSpace: 'srgb-linear' });
  const STAGE = { floor: {}, catcher: {}, composer: { renderTarget1: rt1 } };
  return { renderer, scene, camera: {}, G, STAGE, BOOT: { t: {} }, log, rt1 };
};

const early = (m) => BW.earlyCompile({ renderer: m.renderer, scene: m.scene, camera: m.camera, G: m.G, STAGE: m.STAGE, BOOT: m.BOOT });
// (b) no extension: no-op
{ const m = mkScene(false); const n = early(m); t('b. no KHR_parallel_shader_compile: returns 0, compile() and setRenderTarget() never called, no RT created', n === 0 && m.log.compiles === 0 && m.log.sets.length === 0); }
// (a1) extension: compiles each distinct entry into an RT identical in type/format/samples/depth/stencil/colorSpace, then restores
{ const m = mkScene(true); const n = early(m); const r = m.log.rts[0]; const o = r && r.o;
  t('a. extension: compile() called once per distinct entry', n >= 1 && m.log.compiles === n, `n=${n}`);
  t('a. early RT has the same type/format/samples/depth/stencil/colorSpace as composer.renderTarget1 (cache-hit precondition)', o && o.type === 1016 && o.format === 1023 && o.samples === 2 && o.depthBuffer === true && o.stencilBuffer === false && o.colorSpace === 'srgb-linear');
  t('a. render target restored to previous (null) and temp RT disposed', m.log.sets.at(-1) === null && r.disposed); }
// (a2) a throwing compile: render target still restored (finally), error propagates to the caller's catch
{ const m = mkScene(true, true); let threw = false; try { early(m); } catch (_) { threw = true; }
  t('c. throwing compile(): propagates (caller must catch) but setRenderTarget(prev) still ran', threw && m.log.sets.at(-1) === null); }

// ---- the REAL boot line from index.html
const bootLines = html.match(/^let BW = null; try \{ BW = await BWP; \} catch \(e\) \{[^\n]*\n^if \(BW\) try \{[^\n]*$/m); t('index.html has the isolated two-line `let BW = null; try { BW = await BWP; } catch ...` boot step', !!bootLines);
if (!bootLines) { console.log('\n1 FAILING'); process.exit(1); }
let line = bootLines[0];
if (mutate) line = line.replace('try { BW = await BWP; } catch (e) { console.warn(\'[zg] boot-warm import failed:\', e); }', 'BW = await BWP;');
const AsyncFn = Object.getPrototypeOf(async function () { }).constructor;
const run = async (importPromise, m) => { const warn = console.warn; console.warn = () => { }; try { const f = new AsyncFn('BWP', 'renderer', 'scene', 'camera', 'G', 'STAGE', 'BOOT', line + '\nreturn "REACHED_READY_PATH";'); return await f(importPromise, m.renderer, m.scene, m.camera, m.G, m.STAGE, m.BOOT); } catch (e) { return 'ABORTED:' + e.message; } finally { console.warn = warn; } };
{ const m = mkScene(true); const r = await run(Promise.resolve(BW), m); t('a. boot line with extension reaches the next boot statement and sets BOOT.early', r === 'REACHED_READY_PATH' && m.BOOT.early >= 1, r); }
{ const m = mkScene(false); const r = await run(Promise.resolve(BW), m); t('a/b. boot line without extension reaches the next statement, BOOT.early===0', r === 'REACHED_READY_PATH' && m.BOOT.early === 0, r); }
{ const m = mkScene(true, true); const r = await run(Promise.resolve(BW), m); t('c. boot line with a THROWING compile reaches the next statement (the catch)', r === 'REACHED_READY_PATH', r); }
{ const m = mkScene(true); const failedImport = Promise.reject(new Error('404 boot-warm.js')); failedImport.catch(() => { }); const r = await run(failedImport, m); t('c. boot line with a FAILED dynamic import (404/offline/parse error) reaches the next statement', r === 'REACHED_READY_PATH', r); }
{ const m = mkScene(true); const failedImport = Promise.resolve({ earlyCompile() { throw new Error('x'); } }); const r = await run(failedImport, m); t('c. boot line with an early compile that throws synchronously still reaches the next statement', r === 'REACHED_READY_PATH', r); }
// bootFinish: BW.warmEntries must sit inside bootFinish's try so a failed import degrades to "compile on first use", not a broken boot
{ const i = html.indexOf('async function bootFinish()'), tr = html.indexOf('  try {', i), call = html.indexOf('BW.warmEntries(', i), ct = html.indexOf("catch (e) { console.warn('[zg] boot precompile skipped", i);
  t('c. BW.warmEntries( is inside bootFinish\'s try/catch (a null BW degrades to first-use compile)', tr > 0 && tr < call && call < ct); }
console.log(bad ? `\n${bad} FAILING` : '\nALL OK'); process.exit(bad ? 1 : 0);
