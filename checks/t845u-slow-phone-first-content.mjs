// t845u-slow-phone-first-content (Blake ask t845u, Dec 5 2026: a customer on a slower Android loaded blakezuniga.com and "it literally wouldn't pop up";
// v3 / Blake t856u, Dec 6 2026, the LITERAL goal, as behavior, for EVERY phone including slow ones:
//   (1) the approved intro (the ZUNIGA Folk Blues word and reveal) plays FIRST;
//   (2) the apps/tiles come up AFTER the intro;
//   (3) once the tiles are up they NEVER disappear or blink.)
// This file REPLACES the v2 assertions that encoded "tiles at 8 s before the intro" (zg-tiles-early, lite tiles, hand-off cases (a)-(e)): the behavior Blake asked for changed.
// Owner under test: the ZUNIGA word's intro-phase machine in index.html (zgWordLoad build(): wait -> in -> hold -> down -> done) and its one gate zgIntroGate(),
// extracted by the markers [zg-intro-gate:begin]/[zg-intro-gate:end] and run with node:vm (pure: no DOM, no closure state, no new global / script / request).
// The tiles' owner is harness.js (the REAL file is booted here under a fake DOM + fake timers, fed the zg:reveal events the phase machine emits).
// Cases:
//   W  wiring: the gate decides 'wait'->'in', 'hold'->'down' and the reduced-motion release; one patience constant, one failsafe constant, both used;
//              harness.js / chrome.css carry no early-tiles path.
//   G  gate truth table (pure): ready opens both steps; slow phone (not ready): 'in' only once BOOT.main and now >= T; 'down' never before ready/failsafe;
//              BOOT.main false -> still waits until the failsafe.
//   P  tiles never before the intro: with the word pending (no reveal) the tile row stays hidden (8 s, 60 s, 170 s: the 180 s cap is only the word-never-started fallback).
//   S  phase timeline per phone (real gate + the IN_S/HOLD_S/DOWN_S/QUICK_S parsed from index.html, real harness.js): slow / slow+late main / fast / stall /
//              no-main stall / reduced slow / reduced fast: 'in' first, tiles only at down|widgets|done and after 'in', 'down' not before ready, tiles never removed.
//   F  fast phone unchanged: ready before T gives the same event sequence as the pre-v3 gate (ready only).
// Node, no browser. Runtime < 3 s. Exits nonzero on fail. Never loosened: the old v2 early-tiles assertions are gone because the asked behavior changed.
// Runs: fail-before on c68a30e (v2) and 0cafa16 (live before v2), pass-after on v3: checks/logs/t845u-v3-before-c68a30e.log, -before-0cafa16.log, -after.log
// Browser evidence is not in this file (SwiftShader boot timelines: see the v3 report).
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const thisDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.CHECK_ROOT || path.join(thisDir, '..'));
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };

// --- fake timers -----------------------------------------------------------
function makeTimers() {
  let now = 0, nextId = 1;
  const q = []; // {id, t, fn, every}
  const api = {
    now: () => now,
    setTimeout(fn, ms) { const id = nextId++; q.push({ id, t: now + Math.max(0, +ms || 0), fn, every: 0 }); return id; },
    setInterval(fn, ms) { const id = nextId++; q.push({ id, t: now + Math.max(0, +ms || 0), fn, every: Math.max(1, +ms || 1) }); return id; },
    clearTimeout(id) { const i = q.findIndex((x) => x.id === id); if (i >= 0) q.splice(i, 1); },
    clearInterval(id) { api.clearTimeout(id); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        q.sort((a, b) => a.t - b.t);
        const n = q.find((x) => x.t <= end);
        if (!n) { now = end; return; }
        now = n.t;
        if (n.every) n.t = now + n.every; else q.splice(q.indexOf(n), 1);
        n.fn();
      }
    },
  };
  return api;
}

// --- compact DOM -----------------------------------------------------------
function makeDom() {
  const listeners = new Map();
  const fire = (t, ev) => { for (const fn of (listeners.get(t) || [])) try { fn(ev); } catch (_) {} };
  class Tokens {
    constructor(el) { this.el = el; this._s = new Set(); }
    _sync() { this.el._className = [...this._s].join(' '); }
    add(...xs) { xs.forEach((x) => x && this._s.add(x)); this._sync(); }
    remove(...xs) { xs.forEach((x) => this._s.delete(x)); this._sync(); }
    contains(x) { return this._s.has(x); }
    toggle(x, on) { if (on === false || (on === undefined && this._s.has(x))) this.remove(x); else this.add(x); }
    get value() { return this.el._className; }
    toString() { return this.el._className; }
  }
  class Style {
    constructor() { this._m = {}; }
    setProperty(k, v) { this._m[k] = String(v); this[k] = String(v); }
    getPropertyValue(k) { return this._m[k] || ''; }
  }
  class El {
    constructor(tag, owner) {
      this.tagName = String(tag).toUpperCase();
      this.ownerDocument = owner;
      this.children = [];
      this.parentNode = null;
      this.attributes = {};
      this.style = new Style();
      this.classList = new Tokens(this);
      this._className = '';
      this.id = '';
      this.textContent = '';
      this.innerHTML = '';
      this.hidden = false;
      this.scrollWidth = 0;
      this.clientWidth = 100;
      this.dataset = new Proxy({}, {
        get: (t, k) => t[k] || '',
        set: (t, k, v) => { t[k] = String(v); this.attributes['data-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())] = String(v); return true; },
      });
      this._ls = new Map();
    }
    get className() { return this._className; }
    set className(v) { this._className = String(v); this.classList._s = new Set(String(v).split(/\s+/).filter(Boolean)); }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
      if (k === 'id') this.id = String(v);
      if (k === 'class') this.className = String(v);
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
    }
    getAttribute(k) { return this.attributes[k] ?? null; }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    append(...xs) { for (const x of xs) { if (typeof x === 'string') { const t = new El('#text', this.ownerDocument); t.textContent = x; this.appendChild(t); } else this.appendChild(x); } }
    removeAttribute(k) { delete this.attributes[k]; if (k === 'id') { this.id = ''; } if (k.startsWith('data-')) { const dk = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()); delete this.dataset[dk]; } }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => { for (const c of n.children) { if (match(c, sel)) out.push(c); walk(c); } };
      const match = (n, s) => {
        if (s.startsWith('.')) return n.classList.contains(s.slice(1));
        if (s.startsWith('#')) return n.id === s.slice(1);
        return n.tagName === s.toUpperCase();
      };
      walk(this);
      return out;
    }
    addEventListener(t, fn) { const a = this._ls.get(t) || []; a.push(fn); this._ls.set(t, a); }
    removeEventListener(t, fn) { const a = this._ls.get(t) || []; this._ls.set(t, a.filter((f) => f !== fn)); }
    dispatchEvent(ev) { for (const fn of (this._ls.get(ev.type) || [])) try { fn(ev); } catch (_) {} return true; }
    getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }; }
  }
  const doc = { readyState: 'complete', hidden: false, fonts: { ready: Promise.resolve() } };
  const byId = new Map();
  const body = new El('body', doc);
  const html = new El('html', doc);
  html.appendChild(body);
  doc.body = body;
  doc.documentElement = html;
  doc.createElement = (tag) => new El(tag, doc);
  doc.getElementById = (id) => byId.get(id) || null;
  doc.querySelector = (s) => doc.documentElement.querySelector(s);
  doc.addEventListener = (t, fn) => { const a = listeners.get(t) || []; a.push(fn); listeners.set(t, a); };
  doc.removeEventListener = (t, fn) => { listeners.set(t, (listeners.get(t) || []).filter((f) => f !== fn)); };
  doc.dispatchEvent = (ev) => { fire(ev.type, ev); return true; };
  const register = (el) => { if (el.id) byId.set(el.id, el); };
  const origSet = El.prototype.setAttribute;
  El.prototype.setAttribute = function (k, v) { origSet.call(this, k, v); if (k === 'id') byId.set(this.id, this); };
  return { doc, body, byId, register, El };
}

function installGlobals(timers, dom) {
  const { doc } = dom;
  const windowObj = {
    innerWidth: 412,
    innerHeight: 915,
    devicePixelRatio: 2,
    performance: { now: () => timers.now() },
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {}, removeEventListener() {}, removeListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    location: { search: '', href: 'https://blakezuniga.com/' },
    __zgWordPending: true,
    __homeLayout: null,
  };
  const g = globalThis;
  g.window = windowObj;
  g.document = doc;
  g.performance = windowObj.performance;
  g.setTimeout = timers.setTimeout;
  g.setInterval = timers.setInterval;
  g.clearTimeout = timers.clearTimeout;
  g.clearInterval = timers.clearInterval;
  const RealDate = Date;
  g.Date = class extends RealDate {
    static now() { return 1_700_000_000_000 + timers.now(); }
  };
  g.Date.parse = RealDate.parse;
  g.Date.UTC = RealDate.UTC;
  g.getComputedStyle = () => ({ paddingLeft: '0', paddingBottom: '0', fontSize: '14px', letterSpacing: '0px', visibility: 'visible', opacity: '1', display: 'block' });
  g.URLSearchParams = URLSearchParams;
  g.console = console;
  g.self = windowObj;
  g.location = windowObj.location;
  return windowObj;
}

function buildPage(dom) {
  const load = dom.doc.createElement('div');
  load.id = 'load';
  load.className = 'done';
  load.setAttribute('id', 'load');
  load.classList.add('done');
  const zg = dom.doc.createElement('div');
  zg.id = 'zg-root';
  zg.setAttribute('id', 'zg-root');
  const explore = dom.doc.createElement('button');
  explore.id = 'zg-explore';
  explore.setAttribute('id', 'zg-explore');
  dom.body.appendChild(load);
  dom.body.appendChild(zg);
  dom.body.appendChild(explore);
  dom.byId.set('load', load);
  dom.byId.set('zg-root', zg);
  dom.byId.set('zg-explore', explore);
  return { load, zg, explore };
}

async function bootHarness() {
  const href = pathToFileURL(path.join(root, 'harness.js')).href + '?t=' + Math.random();
  await import(href);
}


// ---------------------------------------------------------------------------------------------------------------------------
const indexSrc = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const harnessSrc = fs.readFileSync(path.join(root, 'harness.js'), 'utf8');
const chromeCss = fs.readFileSync(path.join(root, 'chrome.css'), 'utf8');

// ---- W: wiring + extraction ----
const BEGIN = '// [zg-intro-gate:begin]', END = '// [zg-intro-gate:end]';
const nBegin = indexSrc.split(BEGIN).length - 1, nEnd = indexSrc.split(END).length - 1;
report(nBegin === 1 && nEnd === 1, `W index.html has exactly one [zg-intro-gate] block (begin=${nBegin} end=${nEnd})`);
let gate = null, T = NaN, FAILSAFE = NaN;
if (nBegin === 1 && nEnd === 1) {
  const b0 = indexSrc.indexOf(BEGIN), block = indexSrc.slice(indexSrc.indexOf('\n', b0), indexSrc.indexOf(END));   // from the line after the begin marker
  try {
    const out = vm.runInNewContext(block + '\n;({ zgIntroGate, WAIT_PATIENCE_MS, WAIT_FAILSAFE_MS })', Object.create(null), { timeout: 1000 });
    gate = out.zgIntroGate; T = out.WAIT_PATIENCE_MS; FAILSAFE = out.WAIT_FAILSAFE_MS;
  } catch (e) { console.log('gate block did not run in vm: ' + e.message); }
}
const BUDGET_MS = 8000;   // Blake's goal (t857u): everything up within 8 s; the gate patience (the ONE copy lives in index.html WAIT_PATIENCE_MS) must never exceed it
report(typeof gate === 'function' && T > 0 && T <= BUDGET_MS && FAILSAFE === 60000, `W gate extracted and runs in vm (T=${T} ms <= the 8 s budget, failsafe=${FAILSAFE} ms)`);
const count = (re) => (indexSrc.match(re) || []).length;
report(count(/const WAIT_PATIENCE_MS\s*=/g) === 1 && count(/const WAIT_FAILSAFE_MS\s*=/g) === 1,
  `W the patience time and the failsafe are each defined once (patience defs=${count(/const WAIT_PATIENCE_MS\s*=/g)}, failsafe defs=${count(/const WAIT_FAILSAFE_MS\s*=/g)})`);
report(/function zgIntroGate\([\s\S]{0,300}WAIT_FAILSAFE_MS[\s\S]{0,300}WAIT_PATIENCE_MS/.test(indexSrc), 'W the gate uses both constants (the failsafe is no longer declared-but-unused)');
report(/phase === 'wait'[\s\S]{0,900}?if \(introGate\('in'\)\) \{[\s\S]{0,600}?enterPhase\('in'\);\s*emit\('in'\)/.test(indexSrc) &&
  !/if \(bootReady\(\)\) \{\s*enterPhase\('in'\)/.test(indexSrc), "W 'wait' -> 'in' is decided by the gate (not by BOOT.ready alone)");
report(/phaseU\(HOLD_S\) >= 1 && introGate\('down'\)/.test(indexSrc), "W 'hold' -> 'down' (G.visible, emit down + widgets) is behind the gate");
report(/const open = introGate\('down'\);[\s\S]{0,300}const u = open \? phaseU\(QUICK_S\) : 0;/.test(indexSrc) && !/bootReady\(\) \? phaseU\(QUICK_S\)/.test(indexSrc),
  'W reduced motion: veil / guitar / widgets wait for the gate, the word fades in on its own clock');
report(/if \(earlyIn\) sc = restOf\(camera\)\.want;/.test(indexSrc), "W early start settles the rest scale before the fit lock is measured (browser probe: unsettled sc at 8 s gave a 5% larger, higher name than the approved intro)");
report(/earlyIn = !bootReady\(\)/.test(indexSrc), "W the early start is recorded only when BOOT.ready was not there (normal phones: flag stays false)");
report(!/zg-tiles-early|hideEarlyTiles|lite tile/.test(harnessSrc + chromeCss), 'W harness.js and chrome.css carry no early-tiles path (no tiles before the intro)');
report(!/REVEAL_PENDING_MAX_MS\s*=\s*0\b/.test(harnessSrc) && /REVEAL_PENDING_MAX_MS\s*=\s*180000/.test(harnessSrc), 'W harness.js keeps the 180 s last-resort cap (only for a word that never starts)');

const num = (name) => { const m = indexSrc.match(new RegExp('const ' + name + '\\s*=\\s*([0-9.]+);')); return m ? +m[1] * 1000 : NaN; };
const IN_MS = num('IN_S'), HOLD_MS = num('HOLD_S'), DOWN_MS = num('DOWN_S'), QUICK_MS = num('QUICK_S');
report([IN_MS, HOLD_MS, DOWN_MS, QUICK_MS].every(Number.isFinite), `W phase durations parsed from index.html (in ${IN_MS} hold ${HOLD_MS} down ${DOWN_MS} quick ${QUICK_MS} ms)`);

// ---- G: gate truth table ----
if (typeof gate === 'function') {
  const g = (step, now, ready, main) => gate(step, { now, ready, main });
  let bad = [];
  for (const now of [0, 1000, T - 1, T, T + 8000, 59999, 60000, 100000]) for (const main of [false, true]) for (const step of ['in', 'down']) {
    const want = now >= 60000 ? true : step === 'in' ? (main && now >= T) : false;
    if (g(step, now, false, main) !== want) bad.push(`not-ready ${step} now=${now} main=${main}`);
    if (g(step, now, true, main) !== true) bad.push(`ready ${step} now=${now} main=${main}`);
  }
  report(bad.length === 0, `G gate truth table over now x main x step x ready (mismatches: ${bad.join('; ') || 'none'})`);
  report(g('in', T - 1, false, true) === false && g('in', T, false, true) === true, `G slow phone: 'in' starts exactly at T=${T / 1000} s once the guitar geometry exists`);
  report(g('in', 30000, false, false) === false, "G BOOT.main false (geometry not built) before the failsafe: still waits");
  report(g('down', 30000, false, true) === false && g('down', 59999, false, true) === false, "G 'down' (guitar + tiles) never opens before BOOT.ready or the failsafe");
  report(g('in', 60000, false, false) === true && g('down', 60000, false, false) === true, "G failsafe at 60 s opens both steps even with no BOOT.main / BOOT.ready");
  report(g('in', 2000, true, true) === true && g('down', 2000, true, true) === true, 'G normal phone: BOOT.ready opens both steps at once (as before)');
}

// ---- real-harness runner ----
async function harnessWorld() {
  const timers = makeTimers();
  const dom = makeDom();
  const win = installGlobals(timers, dom);
  win.__zgWordPending = true;
  buildPage(dom);
  await bootHarness();
  const ring = [...(dom.doc.getElementById('zg-root')?.children || [])].find((c) => c.classList.contains('zg-ring'));
  const log = { on: [], off: [] };
  if (ring) {
    const add = ring.classList.add.bind(ring.classList), rem = ring.classList.remove.bind(ring.classList);
    ring.classList.add = (...xs) => { if (xs.includes('zg-on') && !ring.classList.contains('zg-on')) log.on.push(timers.now()); add(...xs); };
    ring.classList.remove = (...xs) => { if (xs.includes('zg-on') && ring.classList.contains('zg-on')) log.off.push(timers.now()); rem(...xs); };
  }
  const on = () => !!(ring && ring.classList.contains('zg-on'));
  const emit = (phase) => { win.__zgWordPending = false; dom.doc.dispatchEvent({ type: 'zg:reveal', detail: { phase } }); };
  return { timers, dom, win, ring, log, on, emit };
}

// ---- P: tiles never before the intro ----
{
  const w = await harnessWorld();
  report(!!w.ring, 'P harness built the tile row (.zg-ring)');
  const seen = [];
  for (const [t, label] of [[8001, '8 s'], [60000, '60 s'], [170000, '170 s']]) { w.timers.advance(t - w.timers.now()); seen.push(`${label}:${w.on()}`); }
  report(seen.every((s) => s.endsWith('false')), `P word pending (ready not there, no 'in' yet): the tile row stays hidden, no black-screen shortcut (${seen.join(' ')})`);
}

if (typeof gate !== 'function') {
  console.log('FAIL t845u-slow-phone-first-content (no gate: this tree has no v3 intro gate)');
  process.exit(1);
}

// ---- S / F: phase timeline per phone ----
// Drives the phase machine's decisions with the REAL gate and the phase durations read from index.html, at 20 Hz frames; feeds the emitted
// zg:reveal phases to the REAL harness.js. mode 'pre' = the pre-v3 rule (BOOT.ready alone) for the F comparison.
function timeline({ readyAt, mainAt, reduced = false, rule = 'v3', endMs = 130000 }) {
  const ev = []; let phase = 'wait', phaseAt = 0, early = false, released = false, inAt = 0, relAt = 0, down = false;
  const open = (step, now) => (rule === 'pre' ? now >= readyAt : gate(step, { now, ready: now >= readyAt, main: now >= mainAt }));
  for (let now = 0; now <= endMs; now += 50) {
    if (phase === 'wait') {
      if (open('in', now)) { early = !(now >= readyAt); inAt = now; phase = 'in'; phaseAt = now; ev.push([now, 'in', early]); }
    } else if (reduced) {
      if (phase === 'done') break;
      const o = rule === 'pre' ? now >= readyAt : open('down', now);
      if (o && early && !released) { released = true; phaseAt = now; }
      const u = o ? Math.min(1, (now - phaseAt) / QUICK_MS) : 0;
      if (u >= 0.15 && !down) { down = true; ev.push([now, 'widgets']); }
      if (u >= 1) { phase = 'done'; ev.push([now, 'done']); }
    } else if (phase === 'in') {
      if (now - phaseAt >= IN_MS) { phase = 'hold'; phaseAt = now; ev.push([now, 'hold']); }
    } else if (phase === 'hold') {
      if (now - phaseAt >= HOLD_MS && (rule === 'pre' ? true : open('down', now))) { phase = 'down'; phaseAt = now; ev.push([now, 'down']); ev.push([now, 'widgets']); }
    } else if (phase === 'down') {
      if (now - phaseAt >= DOWN_MS) { phase = 'done'; ev.push([now, 'done']); break; }
    }
  }
  return ev;
}
async function runScenario(name, opts, expect) {
  const ev = timeline(opts);
  const w = await harnessWorld();
  const firstIn = ev.find((e) => e[1] === 'in'), firstDown = ev.find((e) => e[1] === 'down' || e[1] === 'widgets'), done = ev.find((e) => e[1] === 'done');
  const tileViolations = [];
  for (const e of ev) {
    w.timers.advance(Math.max(0, e[0] - w.timers.now()));
    const before = w.on();
    w.emit(e[1] === 'widgets' ? 'widgets' : e[1]);
    if (!before && w.on() && !(e[1] === 'down' || e[1] === 'widgets' || e[1] === 'done')) tileViolations.push(e[1] + '@' + e[0]);
    if ((e[1] === 'in' || e[1] === 'hold') && w.on()) tileViolations.push('visible-at-' + e[1] + '@' + e[0]);
  }
  w.timers.advance(5000);
  const firstOn = w.log.on[0];
  const readyOrFail = Math.min(opts.readyAt, FAILSAFE);
  const tag = `S ${name}`;
  report(!!firstIn && !!firstDown && !!done, `${tag}: the intro runs to the end (in@${firstIn && firstIn[0]} down@${firstDown && firstDown[0]} done@${done && done[0]} ms)`);
  report(!!firstIn && firstOn !== undefined && firstIn[0] < firstOn, `${tag}: the word ('in' @${firstIn && firstIn[0]}) comes BEFORE the tiles (tiles up @${firstOn}) ms`);
  report(tileViolations.length === 0 && firstOn >= (firstDown ? firstDown[0] : Infinity), `${tag}: tiles only at down|widgets|done, never during in/hold (violations: ${tileViolations.join(',') || 'none'})`);
  report(firstDown && firstDown[0] >= readyOrFail, `${tag}: the guitar + tiles step ('down'/'widgets' @${firstDown && firstDown[0]}) is not before BOOT.ready or the failsafe (${readyOrFail})`);
  report(w.log.off.length === 0 && w.on() && w.log.on.length === 1, `${tag}: once up, the tiles never disappear or blink (on events ${w.log.on.length}, off events ${w.log.off.length}, up at the end ${w.on()})`);
  if (expect) expect(ev, firstIn, firstDown, done);
  return ev;
}
const wait = (a, b) => a === b;
await runScenario('slow phone (geometry built 4.3 s, ready 20 s)', { readyAt: 20000, mainAt: 4300 }, (ev, fi, fd) => {
  report(fi[0] === T && fi[2] === true, `S slow: word 'in' starts at T = ${T / 1000} s with the guitar NOT ready (in@${fi[0]}, early=${fi[2]})`);
  report(fd[0] === 20000, `S slow: hold waits for BOOT.ready, then 'down' (down@${fd[0]})`);
  const holdAt = ev.find((e) => e[1] === 'hold')[0];
  report(holdAt === T + IN_MS, `S slow: the word fade-in is the approved ${IN_MS} ms (hold@${holdAt})`);
});
await runScenario('slow phone, geometry late (main 30 s, ready 40 s)', { readyAt: 40000, mainAt: 30000 }, (ev, fi) => {
  report(fi[0] >= 30000 && fi[0] < 30100, `S slow/late main: 'in' waits for the guitar geometry, not just the clock (in@${fi[0]})`);
});
await runScenario('stall (ready never, geometry built 5 s)', { readyAt: Infinity, mainAt: 5000 }, (ev, fi, fd) => {
  report(fi[0] === T && fd[0] === 60000, `S stall: word at ${T / 1000} s, failsafe lets 'down' + tiles come at 60 s (in@${fi[0]} down@${fd[0]})`);
});
await runScenario('stall, geometry never built', { readyAt: Infinity, mainAt: Infinity }, (ev, fi, fd) => {
  report(fi[0] === 60000 && fd[0] >= 60000 + IN_MS + HOLD_MS, `S no-main stall: nothing is faked before the failsafe; word at 60 s then tiles (in@${fi[0]} down@${fd[0]})`);
});
await runScenario('reduced motion, slow phone', { readyAt: 20000, mainAt: 4300, reduced: true }, (ev, fi, fd) => {
  report(fi[0] === T && fd[1] === 'widgets' && fd[0] >= 20000, `S reduced slow: the word shows first (in@${fi[0]}), widgets only after BOOT.ready (widgets@${fd[0]})`);
});
await runScenario('reduced motion, fast phone', { readyAt: 3000, mainAt: 2000, reduced: true }, (ev, fi, fd) => {
  report(fi[0] === 3000 && fi[2] === false && fd[0] === 3000 + Math.ceil(0.15 * QUICK_MS / 50) * 50, `S reduced fast: unchanged quick path (in@${fi[0]}, widgets@${fd[0]})`);
});

// F: fast phones (ready before T): identical to the pre-v3 rule
{
  let diffs = [];
  for (const reduced of [false, true]) for (const readyAt of [500, 2000, 3000, 5000, 7900]) for (const mainAt of [100, 1000, readyAt]) {
    const a = JSON.stringify(timeline({ readyAt, mainAt: Math.min(mainAt, readyAt), reduced, endMs: 20000 }).map((e) => e.slice(0, 2)));
    const b = JSON.stringify(timeline({ readyAt, mainAt: Math.min(mainAt, readyAt), reduced, endMs: 20000, rule: 'pre' }).map((e) => e.slice(0, 2)));
    if (a !== b) diffs.push(`ready ${readyAt} reduced ${reduced}`);
  }
  report(diffs.length === 0, `F fast phones (ready < T, 30 cases): phase sequence and timing identical to the pre-v3 rule (differences: ${diffs.join('; ') || 'none'})`);
  const ev = timeline({ readyAt: 3000, mainAt: 2000 });
  report(ev[0][0] === 3000 && ev[1][0] === 3000 + IN_MS && ev[2][0] === 3000 + IN_MS + HOLD_MS, `F fast phone: in at ready (${ev[0][0]}), hold ${HOLD_MS} ms after the fade (${ev[2][0]}), then down`);
}

console.log(fail ? 'FAIL t845u-slow-phone-first-content' : 'ok   t845u-slow-phone-first-content');
process.exit(fail ? 1 : 0);
