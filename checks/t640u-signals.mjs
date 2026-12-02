#!/usr/bin/env node
// | t640u-signals | t640u / t667u | every mode / reveal write sets the attribute (and class) AND sends the event together | `node checks/t640u-signals.mjs [--root <dir>] [--plants]` (Node < 2 s) |
// t640u-signals (Blake t640u / t667u; module PLAN step 10: H3 mode signal, H8 reveal signal; Decision 15 fallback-only, WEBSITE under t667u).
// Protects: shared/signals.js is the one writer of body.dataset.mode + 'zg:mode' (setMode, onMode) and of class zg-reveal-done +
// body.dataset.reveal + 'zg:reveal' (setReveal), and every writer site in the tree produces the full signal.
//
// Node only, in a fake DOM (body.dataset / body.classList / document events; every event records the body state at dispatch time).
// (A) shared/signals.js exports setMode, onMode, setReveal. setMode(m): dataset.mode = m and exactly one zg:mode (detail m) seen with
//     the attribute already set. onMode(fn) gets the detail; its unsubscribe stops it. setReveal(phase, extra) for in / hold / down /
//     widgets / done: dataset.reveal = phase ('widgets' -> 'down'), class zg-reveal-done only on 'done' (removed on every other phase,
//     also when it was set before), one zg:reveal whose detail is Object.assign({ phase }, extra) (same keys, same order), seen with the
//     class and dataset already set. Never throws: no body, dispatchEvent throwing, an onMode listener throwing. No window.__ names.
// (B) Every writer site is EXECUTED from the tree's own source (extracted by brace matching; free names resolved in a `with` scope:
//     the fake DOM, the tree's shared/signals.js exports, inert stand-ins for everything else). Each must give the attribute (and for
//     reveal the class) AND the event, the event seen with the state already written:
//       index.html setMode(m, keepFlip) ('walk', 'show'); index.html emit(p, extra) (in, hold, down, widgets, done; detail
//       Object.assign({ phase, skipped }, extra) and zg-intro / zgW._busy kept); index.html word-failed warn() (detail { phase 'done',
//       skipped, failed }); amp13/amp.js emitMode; amp13/index.html __dbg.show(); Decision 15 fallbacks: root amp-chrome.js and
//       amp13/amp-chrome.js Home click with no amp handle on mode 'amp' (attribute AND zg:mode 'show'), harness.js reveal fallback
//       (class AND dataset.reveal 'done' AND zg:reveal 'done').
//     Every site file that calls setMode / setModeSignal / setReveal imports it from a specifier that resolves to shared/signals.js.
// (C) No copies: outside shared/signals.js (and checks/), no site .js / .html writes body.dataset.mode / body.dataset.reveal, builds a
//     CustomEvent('zg:mode' | 'zg:reveal') or adds zg-reveal-done.
// --plants: copies of this tree with (1) setMode skipping the event, (2a) setReveal skipping the dataset, (2b) setReveal skipping
//     the event, (3) root amp-chrome.js fallback back to attribute only, (4) shared/signals.js missing: each must FAIL (child run).
//
// Fails before (HEAD e0c2381 copy): checks/logs/t640u-signals-before.log (amp-chrome x2 + harness fallbacks, missing module, copies).
// Passes after (t640u-build step 10): checks/logs/t640u-signals-after.log. Plants: checks/logs/t640u-signals-plants.log.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const ai = argv.indexOf('--root');
const ROOT = path.resolve(ai >= 0 ? argv[ai + 1] : path.join(HERE, '..'));
const PLANTS = argv.includes('--plants');
// --rev <sha>: run this check on a clean copy of that commit (git archive into a temp dir; used for the fail-before run on e0c2381)
const ri = argv.indexOf('--rev');
if (ri >= 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 't640u-signals-rev-'));
  const tar = spawnSync('git', ['-C', path.join(HERE, '..'), 'archive', argv[ri + 1]], { maxBuffer: 1 << 30 });
  spawnSync('tar', ['-x', '-C', dir], { input: tar.stdout, maxBuffer: 1 << 30 });
  console.log(`INFO --rev ${argv[ri + 1]}: clean copy at ${dir} (index.html ${fs.existsSync(path.join(dir, 'index.html')) ? 'present' : 'MISSING'})`);
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--root', dir], { encoding: 'utf8' });
  process.stdout.write(r.stdout + r.stderr);
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(r.status === null ? 2 : r.status);
}

let fails = 0;
const t = (name, ok, info) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' - ' + info : ''}`); };
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return null; } };

// ---------- fake DOM ----------
const events = [];
class FakeEvent { constructor(type, init) { this.type = type; this.detail = init && 'detail' in init ? init.detail : null; } }
function makeDom() {
  const classes = new Set();
  const body = {
    dataset: {},
    classList: { add: (...c) => c.forEach((x) => classes.add(x)), remove: (...c) => c.forEach((x) => classes.delete(x)), contains: (c) => classes.has(c) }
  };
  const listeners = {};
  const doc = {
    body,
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); },
    dispatchEvent(e) {
      events.push({ type: e.type, detail: e.detail, mode: body.dataset.mode, reveal: body.dataset.reveal, done: classes.has('zg-reveal-done') });
      for (const f of (listeners[e.type] || []).slice()) f(e);
      return true;
    }
  };
  // any other document member a site touches (exitPointerLock, getElementById, ...) is an inert stand-in
  const docP = new Proxy(doc, { get: (o, k) => (k in o ? o[k] : typeof k === 'symbol' ? undefined : hole()) });
  return { doc: docP, body, classes };
}
let DOM = makeDom();
const reset = () => { DOM = makeDom(); globalThis.document = DOM.doc; events.length = 0; };
globalThis.CustomEvent = FakeEvent;
reset();

// ---------- source extraction ----------
function blockEnd(src, open) {   // index of the '}' matching src[open] === '{' (skips strings, templates, comments)
  let d = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) return -1; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 1; if (i <= 0) return -1; continue; }
    if (c === '"' || c === "'" || c === '`') { const q = c; for (i++; i < src.length && src[i] !== q; i++) if (src[i] === '\\') i++; continue; }
    if (c === '{') d++;
    else if (c === '}' && --d === 0) return i;
  }
  return -1;
}
function extract(src, head) {   // text from `head` through its matching '}' (exactly one occurrence of head required)
  if (!src) return null;
  const s = src.indexOf(head);
  if (s < 0 || src.indexOf(head, s + 1) >= 0) return null;
  const o = src.indexOf('{', s + head.length - 1);
  const e = blockEnd(src, o);
  return e < 0 ? null : src.slice(s, e + 1);
}
function hole() { return makeHole(); }
const makeHole = () => new Proxy(function () { }, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => NaN : hole()), apply: () => hole(), construct: () => hole(), set: () => true
});
const BUILTINS = new Set(['Object', 'Math', 'JSON', 'Array', 'Number', 'String', 'Boolean', 'Symbol', 'Promise', 'Error', 'Map', 'Set', 'undefined', 'NaN', 'Infinity']);
function run(code, over) {   // evaluate `code` (an expression) with free names from `over`, else built-ins, else inert holes
  const scope = new Proxy(over, {
    has: (o, k) => k !== Symbol.unscopables,
    get: (o, k) => (k === Symbol.unscopables ? undefined : k in o ? o[k] : BUILTINS.has(k) ? globalThis[k] : hole()),
    set: (o, k, v) => { o[k] = v; return true; }
  });
  // eslint-disable-next-line no-new-func
  return new Function('scope', `with (scope) { return (${code}); }`)(scope);
}

// ---------- (A) shared/signals.js ----------
let S = null;
const sigPath = path.join(ROOT, 'shared/signals.js');
if (fs.existsSync(sigPath)) {
  try { S = await import(pathToFileURL(sigPath).href); } catch (e) { console.log(`INFO import failed: ${e.message}`); }
}
t('A. shared/signals.js exists and exports setMode, onMode, setReveal', !!S && ['setMode', 'onMode', 'setReveal'].every((n) => typeof S[n] === 'function'));
const sig = S || {};
const modeOk = (m, n = 1) => {
  const ev = events.filter((e) => e.type === 'zg:mode');
  return DOM.body.dataset.mode === m && ev.length === n && ev.every((e) => e.detail === e.mode) && ev[ev.length - 1].detail === m;
};
const revealDetail = (phase, extra) => JSON.stringify(Object.assign({ phase }, extra || {}));
const revealOk = (phase, detailJson) => {
  const ev = events.filter((e) => e.type === 'zg:reveal');
  const ds = phase === 'widgets' ? 'down' : phase, done = phase === 'done';
  const last = ev[ev.length - 1];
  return ev.length === 1 && DOM.body.dataset.reveal === ds && DOM.classes.has('zg-reveal-done') === done &&
    last.reveal === ds && last.done === done && JSON.stringify(last.detail) === detailJson;
};
if (S) {
  for (const m of ['show', 'walk', 'amp']) {
    reset(); sig.setMode(m);
    t(`A. setMode('${m}') sets body.dataset.mode and sends one zg:mode with the attribute already set`, modeOk(m), JSON.stringify(events));
  }
  reset();
  const got = []; const off = sig.onMode((d) => got.push(d));
  sig.setMode('walk'); off(); sig.setMode('show');
  t('A. onMode(fn) receives the mode; its unsubscribe stops it', typeof off === 'function' && got.join() === 'walk', JSON.stringify(got));
  for (const [phase, extra] of [['in', { skipped: false }], ['hold'], ['down', { skipped: true }], ['widgets'], ['done', { skipped: true, failed: true }]]) {
    for (const pre of [false, true]) {
      reset(); if (pre) DOM.classes.add('zg-reveal-done');
      sig.setReveal(phase, extra);
      t(`A. setReveal('${phase}'${extra ? ', ' + JSON.stringify(extra) : ''}) class ${pre ? 'set before' : 'unset before'}: class + dataset + one event together, detail kept`,
        revealOk(phase, revealDetail(phase, extra)), JSON.stringify(events));
    }
  }
  let threw = false;
  try {
    reset(); DOM.doc.body = null; sig.setMode('show'); sig.setReveal('done');
    reset(); DOM.doc.dispatchEvent = () => { throw new Error('boom'); }; sig.setMode('show'); sig.setReveal('done');
    reset(); sig.onMode(() => { throw new Error('listener'); }); sig.setMode('walk');
    delete globalThis.document; sig.setMode('show'); sig.setReveal('in'); sig.onMode(() => { })();
  } catch (_) { threw = true; }
  reset();
  t('A. never throws (no body, dispatchEvent throwing, onMode listener throwing, no document)', !threw);
}
const sigSrc = rd('shared/signals.js') || '';
t('A. shared/signals.js adds no window globals and needs no THREE', !/window\.|globalThis\.|from\s*['"]three/.test(sigSrc));

// ---------- (B) writer sites, executed from the tree's own source ----------
const html = rd('index.html'), ampJs = rd('amp13/amp.js'), ampHtml = rd('amp13/index.html');
const chromeRoot = rd('amp-chrome.js'), chrome13 = rd('amp13/amp-chrome.js'), harness = rd('harness.js');
const baseOver = () => ({ document: DOM.doc, CustomEvent: FakeEvent, console: { warn() { }, log() { } }, window: {}, setMode: sig.setMode, setModeSignal: sig.setMode, setReveal: sig.setReveal });
// the free names a site calls must come from shared/signals.js
function importsSignals(src, file, names) {
  const code = src.replace(/^\s*import[^\n]*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1');
  const need = names.filter((n) => new RegExp(`(^|[^.\\w$])${n}\\(`).test(code));
  const have = new Set();
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    if (path.resolve(path.dirname(path.join(ROOT, file)), m[2]) !== sigPath) continue;
    for (const part of m[1].split(',')) { const p = part.trim().split(/\s+as\s+/); if (p[0]) have.add((p[1] || p[0]).trim()); }
  }
  return need.every((n) => have.has(n));
}
function site(name, file, src, fn) {
  let ok = false, info = '';
  try { reset(); ok = fn(); info = JSON.stringify(events); } catch (e) { info = 'threw ' + e.message; }
  t(name, ok, info);
}
// index.html keeps its own local setMode(m, keepFlip) (fly / orbit / buttons); it calls the shared one as setModeSignal
const SITE_FILES = { 'index.html': [html, ['setModeSignal', 'setReveal']], 'amp13/amp.js': [ampJs, ['setMode']], 'amp13/index.html': [ampHtml, ['setMode']],
  'amp-chrome.js': [chromeRoot, ['setMode']], 'amp13/amp-chrome.js': [chrome13, ['setMode']], 'harness.js': [harness, ['setReveal', 'setMode']] };
for (const [f, [src, names]] of Object.entries(SITE_FILES)) {
  t(`B. ${f} present`, src !== null);
  if (src !== null) t(`B. ${f}: every ${names.join(' / ')} it calls is imported from shared/signals.js`, importsSignals(src, f, names));
}

const idxSetMode = extract(html, 'function setMode(m, keepFlip) {');
for (const m of ['walk', 'show']) {
  site(`B. index.html setMode('${m}'): body.dataset.mode + zg:mode together`, 'index.html', html, () => {
    const o = baseOver(); const f = run(idxSetMode, o); f(m); return modeOk(m);
  });
}
const idxEmit = extract(html, 'function emit(p, extra) {');
{
  const seq = [['in'], ['hold'], ['down'], ['widgets', { at: 1 }], ['done']];
  const o = Object.assign(baseOver(), { zgW: {}, skipped: false, window: {} });
  let f = null; try { f = run(idxEmit, o); } catch (_) { }
  reset(); o.document = DOM.doc; DOM.classes.add('zg-reveal-done');
  for (const [p, extra] of seq) {
    let ok = false; events.length = 0;
    try {
      f(p, extra);
      ok = revealOk(p, revealDetail(p, Object.assign({ skipped: false }, extra || {}))) &&
        DOM.classes.has('zg-intro') === (p !== 'done') && o.zgW._busy === (p !== 'done') && o.window.__zgWordPending === false;
    } catch (_) { }
    t(`B. index.html emit('${p}'${extra ? ', ' + JSON.stringify(extra) : ''}): class + dataset.reveal + zg:reveal together, detail { phase, skipped, ...extra }, zg-intro / _busy kept`, ok, JSON.stringify(events));
  }
}
const idxWarn = extract(html, 'const warn = (e) => {');
site('B. index.html word-failed warn(): class + dataset.reveal done + zg:reveal { phase done, skipped, failed } together', 'index.html', html, () => {
  const o = Object.assign(baseOver(), { zgW: {} }); DOM.classes.add('zg-intro');
  const f = run(idxWarn.replace(/^const warn = /, ''), o); f(new Error('x'));
  return revealOk('done', JSON.stringify({ phase: 'done', skipped: true, failed: true })) && !DOM.classes.has('zg-intro') && o.window.__zgWordPending === false;
});
const ampEmit = extract(ampJs, 'function emitMode(mode) {');
site("B. amp13/amp.js emitMode('amp'): body.dataset.mode + zg:mode together", 'amp13/amp.js', ampJs, () => {
  const f = run(ampEmit, baseOver()); f('amp'); return modeOk('amp');
});
const ampShow = extract(ampHtml, 'show() {');
site('B. amp13/index.html __dbg.show(): body.dataset.mode show + zg:mode together', 'amp13/index.html', ampHtml, () => {
  const o = Object.assign(baseOver(), { window: { __ampHandle: null } }); DOM.body.dataset.mode = 'amp';
  const f = run(`({ ${ampShow} }).show`, o); f(); return modeOk('show');
});
const homeClick = (src) => { const s = src ? src.indexOf("home.addEventListener('click', () => {") : -1; return s < 0 ? null : extract(src.slice(s), '() => {'); };
for (const [f, src] of [['amp-chrome.js', chromeRoot], ['amp13/amp-chrome.js', chrome13]]) {
  const body = homeClick(src);
  site(`B. Decision 15: ${f} Home fallback (no amp handle, mode amp): body.dataset.mode show AND zg:mode show`, f, src, () => {
    const o = Object.assign(baseOver(), { getHandle: () => null }); DOM.body.dataset.mode = 'amp';
    run(body, o)(); return modeOk('show');
  });
}
const hFall = harness ? extract(harness, 'if (!revealPhase) {') : null;
site("B. Decision 15: harness.js reveal fallback: class zg-reveal-done AND dataset.reveal done AND zg:reveal done", 'harness.js', harness, () => {
  const o = Object.assign(baseOver(), { revealPhase: '', maybeShowRing: () => { } });
  run(`function () { ${hFall} }`, o)();
  return o.revealPhase === 'done' && revealOk('done', JSON.stringify({ phase: 'done' }));
});

// ---------- (C) no copies ----------
const COPY_RES = [/\bbody\.dataset\.(mode|reveal)\s*=(?!=)/, /CustomEvent\(\s*['"]zg:(mode|reveal)['"]/, /classList\.add\([^)]*['"]zg-reveal-done['"]/];
const hits = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'checks') continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.(m?js|html)$/.test(e.name)) continue;
    const rel = path.relative(ROOT, p);
    if (rel === path.join('shared', 'signals.js')) continue;
    fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (COPY_RES.some((r) => r.test(l))) hits.push(`${rel}:${i + 1}`); });
  }
})(ROOT);
t('C. no mode / reveal writer outside shared/signals.js (body.dataset.mode|reveal =, CustomEvent zg:mode|zg:reveal, add zg-reveal-done)', hits.length === 0, hits.join(', '));

// ---------- plants ----------
if (PLANTS) {
  const FILES = ['index.html', 'harness.js', 'amp-chrome.js', 'amp13/amp-chrome.js', 'amp13/amp.js', 'amp13/index.html', 'shared/signals.js'];
  const plants = [
    ['1 setMode writes the attribute but skips the event', 'shared/signals.js', (s) => s.replace("    document.dispatchEvent(new CustomEvent('zg:mode', { detail: m }));\n", '')],
    ['2a setReveal adds the class but skips the dataset', 'shared/signals.js', (s) => s.replace("    b.dataset.reveal = phase === 'widgets' ? 'down' : phase;\n", '')],
    ['2b setReveal adds the class but skips the event', 'shared/signals.js', (s) => s.replace("    document.dispatchEvent(new CustomEvent('zg:reveal', { detail: Object.assign({ phase }, extra || {}) }));\n", '')],
    ['3 amp-chrome-style fallback that only sets dataset.mode', 'amp-chrome.js', (s) => s.replace("setMode('show');", "document.body.dataset.mode = 'show';")],
    ['4 shared/signals.js missing', 'shared/signals.js', () => null]
  ];
  for (const [name, file, mut] of plants) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 't640u-signals-plant-'));
    let changed = false;
    for (const f of FILES) {
      const src = rd(f); if (src === null) continue;
      const out = f === file ? mut(src) : src;
      if (f === file) changed = out !== src;
      if (out === null) continue;
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), out);
    }
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--root', dir], { encoding: 'utf8' });
    const failed = (r.stdout.match(/^FAIL .*/gm) || []);
    console.log(`INFO plant ${name}: exit ${r.status}; ${failed.length} FAIL line(s), first: ${failed[0] || '-'}`);
    t(`plant ${name} is caught (edit applied, child exit 1)`, changed && r.status === 1);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

console.log(fails ? `RESULT FAIL (${fails})` : 'RESULT PASS');
process.exit(fails ? 1 : 0);
