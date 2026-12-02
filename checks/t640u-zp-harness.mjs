// t640u-zp-harness (helper for t640u-zp-no-blink.mjs and t640u-zp-orbit-mirror.mjs; NOT a registered check).
// Runs the REAL zuniga-philosophy/zp-landing.js (and its real zp-scene / zp-fit / zp-font / zp-entrance and zp-orbit.js) in Node
// against a fake DOM + a recording three.js stand-in, so checks can observe the order of setSize / render calls, layout writes, title
// draws and camera poses without a browser. One page per process (ES module cache): pass the root to test.
// Not provable here: real GPU buffer clearing, real iOS toolbar behaviour, real layout (CSS) sizes.
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

export async function bootPage(root, { reduced = false, touch = true, hero = { w: 390, h: 448 }, main = { w: 390, h: 844 }, motion = 'real' } = {}) {
  const log = { calls: [], layoutWrites: 0, titleDraws: 0, texUpdates: 0, errors: [] };
  const ZP = path.join(root, 'zuniga-philosophy');
  // ---- a ghost: absorbs any property read / call / construct (so unmodelled three.js calls never throw) ----
  const ghost = (over = {}) => {
    const store = new Map(Object.entries(over));
    return new Proxy(function () {}, {
      get(t, k) {
        if (k === Symbol.toPrimitive) return () => 0;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (!store.has(k)) store.set(k, ghost());
        return store.get(k);
      },
      set(t, k, v) { store.set(k, v); return true; },
      apply() { return ghost(); },
      construct() { return ghost(); },
    });
  };
  // ---- fake 2D context: only what the title print needs is modelled ----
  const makeCtx = () => {
    const ctx = ghost({
      font: '', measureText() { return { width: /ZP Mission Pad/.test(ctx.font) ? 120 : 100, actualBoundingBoxAscent: 70 }; },
      fillText(text) { log.titleDraws++; log.calls.push('fillText ' + text); },
    });
    return ctx;
  };
  const makeCanvas = () => {
    const handlers = {};
    const c = { style: {}, width: 0, height: 0, handlers, attrs: {}, getContext: () => makeCtx(), setAttribute(k, v) { c.attrs[k] = v; },
      addEventListener(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); }, setPointerCapture() {}, remove() {}, appendChild() {} };
    return c;
  };
  // ---- recording three.js stand-in (names found in the sources; everything else is a ghost) ----
  class WebGLRenderer {
    constructor() { this.domElement = makeCanvas(); this.capabilities = { getMaxAnisotropy: () => 8 }; this.shadowMap = {}; this._pr = 1; log.renderer = this; }
    setPixelRatio(v) { this._pr = v; log.calls.push('setPixelRatio'); }
    getPixelRatio() { return this._pr; }
    getSize(v) { return v; }   // t640u step 12: shared/stage.js reads it (not recorded: no buffer effect)
    setSize(w, h) { log.calls.push(`setSize ${w}x${h}`); }
    render() { log.calls.push('render'); }
    compile() {}
    setClearColor() {}
    dispose() {}
  }
  class CanvasTexture { constructor(c) { this.canvas = c; } set needsUpdate(v) { if (v) { log.texUpdates++; log.calls.push('texUpdate'); } } }
  class PerspectiveCamera {
    constructor() { this.isPerspectiveCamera = true; log.camera = this; this.aspect = 1; this.pos = [0, 0, 0]; this.look = [0, 0, 0]; const self = this;
      this.position = { set(x, y, z) { self.pos = [x, y, z]; } }; }
    lookAt(x, y, z) { this.look = [x, y, z]; }
    updateProjectionMatrix() {}
    updateMatrixWorld() {}
  }
  const names = new Set();
  // t640u step 12: + shared/stage.js (zp-scene.js wraps it and hands it THREE), when present
  const srcs = fs.readdirSync(ZP).filter((f) => /\.js$/.test(f)).map((f) => path.join(ZP, f)).concat([path.join(root, 'shared', 'stage.js')].filter((p) => fs.existsSync(p)));
  for (const f of srcs) for (const m of fs.readFileSync(f, 'utf8').matchAll(/THREE\.(\w+)/g)) names.add(m[1]);
  const custom = { WebGLRenderer, CanvasTexture, PerspectiveCamera };
  globalThis.__t640u3 = (n) => custom[n] || ghost();
  const body = [...names].map((n) => `export const ${n} = globalThis.__t640u3(${JSON.stringify(n)});`).join('\n');
  // motion: 'real' = zp-orbit.js as shipped; 'missing' = the import fails; 'throw' = a module whose functions throw (failure isolation)
  const boom = 'export const PITCH_MIN = -1.35, PITCH_MAX = 1.45; export const createOrbit = () => ({ yaw: 0, pitch: 0.11, sYaw: 0, sPitch: 0.11, t: 0 }); export const dragOrbit = () => { throw new Error("boom drag"); }; export const stepOrbit = () => { throw new Error("boom step"); }; export const orbitOffset = () => { throw new Error("boom offset"); }; export const orbitSettled = () => true;';
  const hooks = `export async function resolve(s, c, n) { if (s === 'three') return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(body)}), shortCircuit: true };
    if (/zp-orbit\\.js$/.test(s) && ${JSON.stringify(motion)} === 'missing') throw new Error('Cannot find module (t640u harness: motion missing)');
    if (/zp-orbit\\.js$/.test(s) && ${JSON.stringify(motion)} === 'throw') return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(boom)}), shortCircuit: true };
    return n(s, c); }`;
  register('data:text/javascript,' + encodeURIComponent(hooks));

  // ---- fake DOM ----
  const raf = { q: [], id: 0 };
  const el = (size) => ({ clientWidth: size.w, clientHeight: size.h, dataset: {}, style: {}, appendChild(c) { this.canvas = c; }, append() {}, querySelector() { return null; } });
  const heroEl = el(hero), mainEl = el(main);
  const root$ = { dataset: {}, style: { setProperty() { log.layoutWrites++; log.calls.push('layoutVar'); } } };
  const ro = [];
  class ResizeObserver { constructor(cb) { this.cb = cb; } observe(t) { ro.push({ t, cb: this.cb }); } }
  class IntersectionObserver { observe() {} }
  class FontFace { constructor() { this.status = 'unloaded'; } async load() { this.status = 'loaded'; return this; } }
  const win = { innerWidth: main.w, innerHeight: main.h, devicePixelRatio: 2, listeners: {}, addEventListener(ev, fn) { (win.listeners[ev] = win.listeners[ev] || []).push(fn); },
    matchMedia: () => ({ matches: reduced }), ResizeObserver, IntersectionObserver };
  const doc = { hidden: false, documentElement: root$, fonts: { add() {}, addEventListener() {} }, addEventListener() {}, createElement: () => makeCanvas(),
    getElementById: (id) => (id === 'zp-hero' ? heroEl : null), querySelector: (s) => (s === 'main' ? mainEl : null) };
  // t640u step 12: shared/stage.js reads location.search (?glow= test hook) now that zp-scene.js wraps it: an empty query, like the real page
  Object.assign(globalThis, { location: { search: '', href: 'http://localhost/zuniga-philosophy/' }, window: win, document: doc, FontFace, ResizeObserver, IntersectionObserver, requestAnimationFrame: (cb) => { raf.q.push({ id: ++raf.id, cb }); return raf.id; },
    cancelAnimationFrame: (id) => { raf.q = raf.q.filter((r) => r.id !== id); } });
  Object.defineProperty(globalThis, 'navigator', { value: { maxTouchPoints: touch ? 5 : 0 }, configurable: true });
  globalThis.screen = { width: main.w, height: main.h };
  globalThis.devicePixelRatio = 2;

  const warns = [];
  const origWarn = console.warn; console.warn = (...a) => { warns.push(a.map(String).join(' ')); };
  let loadErr = null;
  try { await import(pathToFileURL(path.join(ZP, 'zp-landing.js')).href); } catch (e) { loadErr = e; }
  for (let i = 0; i < 40 && !root$.dataset.zpReady; i++) await new Promise((r) => setImmediate(r));
  console.warn = origWarn;

  let now = 1000;
  const page = {
    log, warns, loadErr, ready: !!root$.dataset.zpReady, hero: heroEl, main: mainEl, win, canvas: log.renderer && log.renderer.domElement, root$,
    // run one animation frame (all callbacks queued before it, in registration order, like a browser); returns the calls it made
    frame(dtMs = 16) {
      now += dtMs;
      const start = log.calls.length, batch = raf.q; raf.q = [];
      for (const r of batch) r.cb(now);
      return log.calls.slice(start);
    },
    frames(n, dtMs = 16) { for (let i = 0; i < n; i++) page.frame(dtMs); },
    pending: () => raf.q.length,
    // a ResizeObserver delivery for one element (what the browser does before paint when its box changed)
    fireResize(target) { for (const r of ro) if (r.t === target) r.cb([]); },
    fireWindowResize() { for (const fn of win.listeners.resize || []) fn({}); },
    pointer(type, o) { for (const fn of (page.canvas.handlers[type] || [])) fn({ pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0, ...o }); },
  };
  return page;
}
