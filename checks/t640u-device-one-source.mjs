#!/usr/bin/env node
// t640u-device-one-source (Blake t640u / t646u / t667u; module PLAN step 6: F4 device rule x10+, F5 light slot, H9 viewport).
// Protects: the device rules live in ONE place, shared/device.js, and every export equals the OLD inlined formula it replaced (the
// formulas below are copied verbatim from HEAD ec73022 and the check verifies that with `git show ec73022:<file>`, so they cannot
// drift along with a new formula). Three questions stay separate (Q1 image budget, Q2 touch input, Q3 reduced motion); the viewport
// stays layout/doc.js viewportOf.
//
// (A) Node, 8 stubbed environments (the table; reduced-motion = coarse XOR touch XOR small, so each factor is on in 4 of 8 rows):
//        env  pointer:coarse  'ontouchstart' in window  min(screen w,h) < 600  reduced-motion   what it stands for
//        E1        0                  0                         0                    0          desktop, mouse
//        E2        0                  0                         1                    1          small screen, mouse
//        E3        0                  1                         0                    1          touch laptop (fine pointer + touch screen)
//        E4        0                  1                         1                    0          small touch screen, fine primary pointer
//        E5        1                  0                         0                    1          coarse pointer, no touch handler
//        E6        1                  0                         1                    0          coarse, small, no touch handler
//        E7        1                  1                         0                    0          tablet
//        E8        1                  1                         1                    1          phone
//     plus the same 8 with reduced-motion flipped (all 16 combinations). In each env a FRESH copy of shared/device.js is imported
//     and every export is compared with every old site formula:
//        PHONE_TIER        == index.html MOBILE (:1762) == amp13/amp.js AMP10_PHONE (:165)
//        TOUCH_INPUT       == index.html TOUCH (:1747) == amp13/amp-walk.js isTouch (:61) == amp13/amp-chrome.js HINT_WALK_TOUCH (:22)
//                             == amp13/amp-chrome.js body.touch (:42-43)
//        coarseNow()       == walk-help.js isTouch (:16-17, `mq ? mq.matches : 'ontouchstart' in window`) == index.html live touch (:3573, :3902)
//        reducedMotion()   == index.html :2069, :3002, :3145 (truthiness), :4433 (truthiness) == amp13/amp-walk.js :115
//        LIGHT_SLOT_COARSE -> index.html AMP7_SLOTS length (:1803, 2 or 3) and amp13/amp.js pilot pointLight (:2496-2497)
//        anisoFor(r)       == index.html Q.aniso (:1767) for getMaxAnisotropy() in 1, 2, 4, 8, 16
//     Live: after import, flipping coarse / reduced-motion moves coarseNow() / reducedMotion() like the old live reads, while
//     PHONE_TIER / TOUCH_INPUT / LIGHT_SLOT_COARSE keep their boot value (like index.html TOUCH / MOBILE / AMP7_SLOTS).
//     Viewport (H9): viewportOf(w, h) === 'phone' == photo-tv.js:622 `innerWidth < 600 || innerWidth < innerHeight` on a w x h grid.
// (B) Node, fallback environments (documented, gating only where today's sites agree): no matchMedia, matchMedia throws, no
//     window / screen at all. Import never throws; every value is a boolean; values listed against each old site.
// (C) Self-test: five drifted device modules (TOUCH_INPUT merged with coarseNow, PHONE_TIER without the screen test,
//     LIGHT_SLOT_COARSE = TOUCH_INPUT, coarseNow = TOUCH_INPUT, aniso 8/4 swapped) must each FAIL the (A) comparison.
// (D) Browser (Playwright chromium, local static server, both pages at once): / at 1280x800 (fine pointer) and with coarse
//     emulation (390x844, hasTouch + isMobile; asserts matchMedia('(pointer: coarse)') really matches). From the guitar's boot-ready
//     frame until 3 s after the amp is shown, every frame's scene light signature (visible lights by type + shadow casters) is the
//     same (the amp's lights replace the AMP7 slots one for one), the slot count is 3 (fine) / 2 (coarse), every shader program
//     present at boot-ready is still in renderer.info.programs, and (no recompile) every boot-ready scene material still uses the
//     SAME program (renderer.properties currentProgram id) after the amp. No page errors.
//
// Usage: node checks/t640u-device-one-source.mjs [--root <siteRoot>] [--no-browser]
// Exit 0 PASS, 1 FAIL. Runtime ~110 s (browser, software GL; 170 s watchdog); Node part < 1 s.
// Evidence (new check: FAIL before, PASS after):
//   before (HEAD ec73022 copy, no shared/device.js): checks/logs/t640u-device-one-source-before.log -> FAIL (exit 1)
//   after  (t640u-build step 6):                     checks/logs/t640u-device-one-source-after.log  -> PASS (exit 0)
//   Before vs after browser logs: light signatures and slot counts are identical (fine 3 slots / 14 lights, coarse 2 slots / 13 lights), and all 62 boot-ready materials keep the same program. Boot-ready program counts match (32 fine / 31 coarse). End-of-run program totals can differ by one (before 49/48, after 48/47) and are not a gating number.
//   (D) can fail: checks/logs/t640u-device-one-source-plant-f5.log (step-6 tree copy with amp.js pilot pointLight forced true, the F5
//   drift): coarse page FAILs the light signature (13 -> 14 lights) and no-recompile (58 of 62 materials switch program) -> exit 1.
//   Logs are written with a 230 s limit (checks/run-log.mjs stops a run at 60 s; the browser part takes ~2 min).
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const ai = argv.indexOf('--root');
const root = path.resolve(ai >= 0 ? argv[ai + 1] : path.join(HERE, '..'));
const NO_BROWSER = argv.includes('--no-browser');
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); return ok; };
const info = (msg) => console.log(`info ${msg}`);
console.log('root: ' + root);

// ---------- the OLD formulas, verbatim from HEAD ec73022 (verified below with git show) ----------
const OLD_REV = 'ec73022';
const OLD = {
  TOUCH: { file: 'index.html', line: 1747, src: "(window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window" },
  MOBILE: { file: 'index.html', line: 1762, src: 'TOUCH || Math.min(screen.width, screen.height) < 600' },
  AMP10_PHONE: { file: 'amp13/amp.js', line: 165, src: "(() => { try { return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || Math.min(screen.width, screen.height) < 600; } catch (_) { return false; } })()" },
  WALK_isTouch: { file: 'amp13/amp-walk.js', line: 61, src: "() => { try { return !!((window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window); } catch (_) { return false; } }" },
  HINT_WALK_TOUCH: { file: 'amp13/amp-chrome.js', line: 22, src: "(() => { try { return !!((window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window); } catch (_) { return false; } })()" },
  CHROME_body: { file: 'amp13/amp-chrome.js', line: 42, src: "    const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;\n    if (coarse || 'ontouchstart' in window) document.body.classList.add('touch');" },
  HELP_mq: { file: 'walk-help.js', line: 16, src: "  const mq = window.matchMedia ? matchMedia('(pointer: coarse)') : null;\n  const isTouch = () => (mq ? mq.matches : 'ontouchstart' in window);" },
  LIVE_touch: { file: 'index.html', line: 3573, src: "  try { touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); } catch (_) { touch = false; }", count: 2 },
  AMP7_SLOTS: { file: 'index.html', line: 1803, src: "try { if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) AMP7_SLOTS.push(new THREE.PointLight(0x000000, 0, 1, 0)); } catch (_) { }" },
  PILOT: { file: 'amp13/amp.js', line: 2496, src: "!(typeof matchMedia === 'function'\n            && matchMedia('(pointer: coarse)').matches)" },
  ANISO: { file: 'index.html', line: 1767, src: 'Math.min(renderer.capabilities.getMaxAnisotropy(), MOBILE ? 4 : 8)' },
  RM_2069: { file: 'index.html', line: 2069, src: "!!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)" },
  RM_3002: { file: 'index.html', line: 3002, src: "() => { try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; } }" },
  RM_3145: { file: 'index.html', line: 3145, src: "!!instant || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)" },
  RM_4433: { file: 'index.html', line: 4433, src: "window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;" },
  RM_WALK: { file: 'amp13/amp-walk.js', line: 115, src: "    try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }\n    catch (_) { return false; }" },
  VIEWPORT: { file: 'photo-tv/photo-tv.js', line: 622, src: 'innerWidth < 600 || innerWidth < innerHeight' },
};
// each old formula as a callable (global scope, so `window`, `matchMedia`, `screen` are the stubs on globalThis)
const fn = (args, body) => new Function(...args, body);
const OLDF = {
  TOUCH: fn([], `return ${OLD.TOUCH.src};`),
  MOBILE: fn(['TOUCH'], `return ${OLD.MOBILE.src};`),
  AMP10_PHONE: fn([], `return ${OLD.AMP10_PHONE.src};`),
  WALK_isTouch: fn([], `return (${OLD.WALK_isTouch.src})();`),
  HINT_WALK_TOUCH: fn([], `return ${OLD.HINT_WALK_TOUCH.src};`),
  CHROME_body: fn([], `let on = false; const document = { body: { classList: { add: () => { on = true; } } } };\n  try {\n${OLD.CHROME_body.src}\n  } catch (_) {}\n return on;`),
  HELP_mq: fn([], `${OLD.HELP_mq.src}\n return isTouch;`),   // returns the live isTouch closure (mq made once, read live)
  LIVE_touch: fn([], `let touch = false;\n${OLD.LIVE_touch.src}\n return touch;`),
  AMP7_SLOTS: fn([], `const THREE = { PointLight: function () { this.isPointLight = true; } }; const AMP7_SLOTS = [{}, {}];\n${OLD.AMP7_SLOTS.src}\n return AMP7_SLOTS.length;`),
  PILOT: fn([], `return ${OLD.PILOT.src};`),
  ANISO: fn(['renderer', 'MOBILE'], `return ${OLD.ANISO.src};`),
  RM_2069: fn([], `try {\n return ${OLD.RM_2069.src};\n } catch (_) { return false; }`),
  RM_3002: fn([], `return (${OLD.RM_3002.src})();`),
  RM_3145: fn(['instant'], `return ${OLD.RM_3145.src};`),
  RM_4433: fn([], `return ${OLD.RM_4433.src}`),
  RM_WALK: fn([], `const reduced = () => {\n${OLD.RM_WALK.src}\n  };\n return reduced();`),
  VIEWPORT: fn(['innerWidth', 'innerHeight'], `return ${OLD.VIEWPORT.src};`),
};

// (0) the old formulas really are HEAD ec73022's text (so they cannot drift with the new code)
{
  let missing = [];
  for (const [k, o] of Object.entries(OLD)) {
    let txt = null;
    try { txt = execFileSync('git', ['-C', path.join(HERE, '..'), 'show', `${OLD_REV}:${o.file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch (_) { }
    const n = txt == null ? -1 : txt.split(o.src).length - 1;
    if (n !== (o.count || 1)) missing.push(`${k} (${o.file}: ${n < 0 ? 'git show failed' : n + 'x'})`);
  }
  report(missing.length === 0, `(0) all ${Object.keys(OLD).length} old formulas found verbatim in ${OLD_REV} (${missing.length ? 'MISSING: ' + missing.join(', ') : 'each exactly as often as expected'})`);
}

// ---------- environment stubs ----------
const ST = { coarse: false, touch: false, small: false, reduced: false, mm: 'ok' };   // mm: 'ok' | 'none' | 'throws'
const mql = (q) => ({ media: q, get matches() { return /pointer:\s*coarse/.test(q) ? ST.coarse : /prefers-reduced-motion:\s*reduce/.test(q) ? ST.reduced : false; } });
const G = globalThis;
const KEYS = ['window', 'matchMedia', 'screen'];
const saved = Object.fromEntries(KEYS.map((k) => [k, Object.getOwnPropertyDescriptor(G, k)]));
function setEnv(e) {
  Object.assign(ST, { mm: 'ok' }, e);
  for (const k of KEYS) delete G[k];
  if (e.noWindow) return;
  const w = {};
  if (ST.mm === 'ok') w.matchMedia = mql;
  if (ST.mm === 'throws') w.matchMedia = () => { throw new Error('matchMedia stub throws'); };
  if (ST.touch) w.ontouchstart = null;
  G.window = w;
  if (w.matchMedia) G.matchMedia = w.matchMedia;
  if (!e.noScreen) G.screen = ST.small ? { width: 390, height: 844 } : { width: 1920, height: 1080 };
}
function restoreEnv() { for (const k of KEYS) { delete G[k]; if (saved[k]) Object.defineProperty(G, k, saved[k]); } }
const safe = (f) => { try { return { v: f() }; } catch (e) { return { err: e.message }; } };
const show = (r) => ('err' in r ? 'throws' : JSON.stringify(r.v));

const devFile = path.join(root, 'shared/device.js');
const devSrc = fs.existsSync(devFile) ? fs.readFileSync(devFile, 'utf8') : null;
report(devSrc != null, `(A) shared/device.js exists under the root (${path.relative(process.cwd(), devFile) || devFile})`);
let seq = 0;
// a fresh module instance per env: the file URL with a unique query (or a data: URL for the drifted self-test copies)
const freshImport = (src) => import(src == null ? `${pathToFileURL(devFile).href}?env=${++seq}` : `data:text/javascript,${encodeURIComponent(src + `\n// fresh ${++seq}`)}`);
const viewportOf = await (async () => {
  try { return (await import(pathToFileURL(path.join(root, 'layout/doc.js')).href)).viewportOf; } catch (_) { return null; }
})();

const ENVS = [];
for (const [c, t, s] of [[0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1], [1, 0, 0], [1, 0, 1], [1, 1, 0], [1, 1, 1]]) {
  ENVS.push({ id: `E${ENVS.length + 1}`, coarse: !!c, touch: !!t, small: !!s, reduced: !!(c ^ t ^ s) });
}
const ENVS16 = [...ENVS, ...ENVS.map((e) => ({ ...e, id: e.id + "'", reduced: !e.reduced }))];
const NEED = ['PHONE_TIER', 'TOUCH_INPUT', 'coarseNow', 'reducedMotion', 'LIGHT_SLOT_COARSE', 'anisoFor'];

// compare one device module source (null = the real file) with the old formulas over the 16 envs; returns mismatch lines
async function compareAll(src, { print = false } = {}) {
  const bad = [];
  for (const e of ENVS16) {
    setEnv(e);
    let D;
    try { D = await freshImport(src); } catch (err) { bad.push(`${e.id}: import threw ${err.message}`); restoreEnv(); continue; }
    const miss = NEED.filter((k) => !(k in D));
    if (miss.length) { bad.push(`${e.id}: missing exports ${miss.join(', ')}`); restoreEnv(); continue; }
    const oT = OLDF.TOUCH(), oM = OLDF.MOBILE(oT);
    const helpIsTouch = OLDF.HELP_mq();
    const rows = [
      ['PHONE_TIER', D.PHONE_TIER, [['MOBILE', oM], ['AMP10_PHONE', OLDF.AMP10_PHONE()]]],
      ['TOUCH_INPUT', D.TOUCH_INPUT, [['TOUCH', oT], ['amp-walk isTouch', OLDF.WALK_isTouch()], ['HINT_WALK_TOUCH', OLDF.HINT_WALK_TOUCH()], ['amp-chrome body.touch', OLDF.CHROME_body()]]],
      ['coarseNow()', D.coarseNow(), [['walk-help isTouch', helpIsTouch()], ['index live touch', OLDF.LIVE_touch()]]],
      ['reducedMotion()', D.reducedMotion(), [[':2069', OLDF.RM_2069()], [':3002', OLDF.RM_3002()], [':3145 (truthy)', !!OLDF.RM_3145(false)], [':4433 (truthy)', !!OLDF.RM_4433()], ['amp-walk :115', OLDF.RM_WALK()]]],
      ['AMP7 slots (2 + !LIGHT_SLOT_COARSE)', 2 + (D.LIGHT_SLOT_COARSE ? 0 : 1), [['index AMP7_SLOTS', OLDF.AMP7_SLOTS()]]],
      ['pilot pointLight (!LIGHT_SLOT_COARSE)', !D.LIGHT_SLOT_COARSE, [['amp.js pilot', OLDF.PILOT()]]],
    ];
    for (const max of [1, 2, 4, 8, 16]) {
      const r = { capabilities: { getMaxAnisotropy: () => max } };
      rows.push([`anisoFor(max ${max})`, D.anisoFor(r), [['Q.aniso', OLDF.ANISO(r, oM)]]]);
    }
    for (const [name, v, olds] of rows) for (const [on, ov] of olds) if (v !== ov) bad.push(`${e.id}: ${name} = ${JSON.stringify(v)} but old ${on} = ${JSON.stringify(ov)}`);
    if (!(typeof D.PHONE_TIER === 'boolean' && typeof D.TOUCH_INPUT === 'boolean' && typeof D.LIGHT_SLOT_COARSE === 'boolean')) bad.push(`${e.id}: a constant is not a boolean`);
    if (print && !e.id.endsWith("'")) {
      info(`(A) ${e.id} coarse=${+e.coarse} touch=${+e.touch} small=${+e.small} reduced=${+e.reduced}: PHONE_TIER ${D.PHONE_TIER} (old MOBILE ${oM}), TOUCH_INPUT ${D.TOUCH_INPUT} (old TOUCH ${oT}), coarseNow ${D.coarseNow()} (old walk-help ${helpIsTouch()}), reducedMotion ${D.reducedMotion()}, LIGHT_SLOT_COARSE ${D.LIGHT_SLOT_COARSE} (old AMP7 slots ${OLDF.AMP7_SLOTS()}, old pilot pointLight ${OLDF.PILOT()}), anisoFor(16) ${D.anisoFor({ capabilities: { getMaxAnisotropy: () => 16 } })}`);
    }
    // live: flip coarse and reduced-motion after import
    const before = { P: D.PHONE_TIER, T: D.TOUCH_INPUT, L: D.LIGHT_SLOT_COARSE };
    ST.coarse = !ST.coarse; ST.reduced = !ST.reduced;
    if (D.coarseNow() !== helpIsTouch()) bad.push(`${e.id} live: coarseNow() ${D.coarseNow()} vs walk-help isTouch() ${helpIsTouch()} after the pointer flips`);
    if (D.coarseNow() !== OLDF.LIVE_touch()) bad.push(`${e.id} live: coarseNow() vs index live touch after the pointer flips`);
    if (D.reducedMotion() !== OLDF.RM_3002()) bad.push(`${e.id} live: reducedMotion() vs :3002 after reduced-motion flips`);
    if (D.PHONE_TIER !== before.P || D.TOUCH_INPUT !== before.T || D.LIGHT_SLOT_COARSE !== before.L) bad.push(`${e.id} live: a boot-time constant changed`);
    restoreEnv();
  }
  return bad;
}

if (devSrc != null) {
  const bad = await compareAll(null, { print: true });
  report(bad.length === 0, `(A) 16 envs (the 8-row table + reduced-motion flipped): every export equals every old site formula, live reads stay live, boot constants stay put (${bad.length ? bad.length + ' mismatch(es): ' + bad.slice(0, 6).join(' | ') : '0 mismatches'})`);

  // H9 viewport
  if (report(typeof viewportOf === 'function', '(A) layout/doc.js exports viewportOf')) {
    const diff = [];
    for (let w = 200; w <= 2600; w += 7) for (let h = 200; h <= 2600; h += 11) if ((viewportOf(w, h) === 'phone') !== OLDF.VIEWPORT(w, h)) diff.push(`${w}x${h}`);
    for (const [w, h] of [[599, 400], [600, 400], [600, 600], [600, 601], [601, 601], [1280, 800], [390, 844], [844, 390]]) if ((viewportOf(w, h) === 'phone') !== OLDF.VIEWPORT(w, h)) diff.push(`${w}x${h}`);
    report(diff.length === 0, `(A) H9: viewportOf(w, h) === 'phone' equals photo-tv.js:622's old predicate on a ${Math.ceil(2401 / 7)} x ${Math.ceil(2401 / 11)} grid + 8 edge sizes (${diff.length} differ${diff.length ? ': ' + diff.slice(0, 5).join(', ') : ''})`);
  }

  // (B) fallbacks
  const FB = [
    { id: 'F1 no matchMedia, touch handler, large screen', mm: 'none', touch: true },
    { id: 'F2 no matchMedia, no touch, small screen', mm: 'none', small: true },
    { id: 'F3 matchMedia throws, touch handler', mm: 'throws', touch: true },
    { id: 'F4 matchMedia throws, no touch, no screen', mm: 'throws', noScreen: true },
    { id: 'F5 no window, no screen (bare Node)', noWindow: true, noScreen: true },
  ];
  for (const e of FB) {
    setEnv({ coarse: false, touch: false, small: false, reduced: false, ...e });
    let D = null, err = null;
    try { D = await freshImport(null); } catch (x) { err = x; }
    if (!report(!!D, `(B) ${e.id}: shared/device.js imports without throwing${err ? ' (threw ' + err.message + ')' : ''}`)) { restoreEnv(); continue; }
    const cN = safe(() => D.coarseNow()), rM = safe(() => D.reducedMotion());
    const allBool = [D.PHONE_TIER, D.TOUCH_INPUT, D.LIGHT_SLOT_COARSE, cN.v, rM.v].every((x) => typeof x === 'boolean');
    report(allBool && !('err' in cN) && !('err' in rM), `(B) ${e.id}: no export throws, all booleans: PHONE_TIER ${D.PHONE_TIER}, TOUCH_INPUT ${D.TOUCH_INPUT}, coarseNow ${show(cN)}, reducedMotion ${show(rM)}, LIGHT_SLOT_COARSE ${D.LIGHT_SLOT_COARSE}`);
    const oT = safe(OLDF.TOUCH), oM = 'err' in oT ? oT : safe(() => OLDF.MOBILE(oT.v));
    info(`(B) ${e.id}: old sites: TOUCH ${show(oT)}, MOBILE ${show(oM)}, AMP10_PHONE ${show(safe(OLDF.AMP10_PHONE))}, amp-walk isTouch ${show(safe(OLDF.WALK_isTouch))}, walk-help isTouch ${show(safe(() => OLDF.HELP_mq()()))}, index live touch ${show(safe(OLDF.LIVE_touch))}, AMP7 slots ${show(safe(OLDF.AMP7_SLOTS))}, amp pilot pointLight ${show(safe(OLDF.PILOT))}, reduced :3002 ${show(safe(OLDF.RM_3002))}`);
    // gating where the old sites define a value: the page's boot values (index.html) when they did not throw
    if (!('err' in oT)) report(D.TOUCH_INPUT === oT.v, `(B) ${e.id}: TOUCH_INPUT equals the page's old TOUCH (${oT.v})`);
    if (!('err' in oM)) report(D.PHONE_TIER === oM.v, `(B) ${e.id}: PHONE_TIER equals the page's old MOBILE (${oM.v})`);
    const s = safe(OLDF.AMP7_SLOTS);
    if (!('err' in s) && !e.noWindow) report(2 + (D.LIGHT_SLOT_COARSE ? 0 : 1) === s.v, `(B) ${e.id}: LIGHT_SLOT_COARSE keeps the page's old AMP7 slot count (${s.v})`);
    if (e.noWindow) report(D.LIGHT_SLOT_COARSE === false, `(B) ${e.id}: LIGHT_SLOT_COARSE falls back to desktop (false), like amp.js's typeof matchMedia guard`);
    const h = safe(() => OLDF.HELP_mq()());
    if (!('err' in h) && !('err' in cN)) report(cN.v === h.v, `(B) ${e.id}: coarseNow() equals walk-help's old isTouch() (${h.v})`);
    restoreEnv();
  }

  // (C) drift self-test: each drifted copy must be caught by (A)
  const DRIFT = [
    ['TOUCH_INPUT merged with coarseNow (no touch handler)', (s) => s.replace("return coarseBoot() || 'ontouchstart' in window;", 'return coarseBoot();')],
    ['PHONE_TIER without the screen test', (s) => s.replace('return Math.min(screen.width, screen.height) < 600;', 'return false;')],
    ['LIGHT_SLOT_COARSE = TOUCH_INPUT', (s) => s.replace('try { return coarseBoot(); } catch (_) { return true; }', 'return TOUCH_INPUT;')],
    ['coarseNow = TOUCH_INPUT (touch laptop gets the phone card)', (s) => s.replace("try { return !!(COARSE_MQ ? COARSE_MQ.matches : 'ontouchstart' in window); } catch (_) { return false; }", 'return TOUCH_INPUT;')],
    ['anisoFor 8 / 4 swapped', (s) => s.replace('PHONE_TIER ? 4 : 8', 'PHONE_TIER ? 8 : 4')],
  ];
  for (const [name, edit] of DRIFT) {
    const d = edit(devSrc);
    if (d === devSrc) { report(false, `(C) drift "${name}": the plant did not apply (stale self-test)`); continue; }
    const bad = await compareAll(d);
    report(bad.length > 0, `(C) drift "${name}" is caught by (A): ${bad.length} mismatch(es)${bad.length ? ', e.g. ' + bad[0] : ''}`);
  }

  // (E) t640u predicates step (Blake via the parent, 2:05 AM ET Dec 2): the two exports moved here are pinned to their OWN old inline
  // sites (verbatim at OLD2_REV), separately from (A): they are NOT compared with, or merged into, PHONE_TIER / TOUCH_INPUT /
  // LIGHT_SLOT_COARSE. Node only (no browser needed: both are pure reads).
  const OLD2_REV = '1f8338b';
  const OLD2 = {
    ZP_touch: { file: 'zuniga-philosophy/zp-landing.js', src: '  const touch = (navigator.maxTouchPoints || 0) > 0;\n' },
    ROW_phone: { file: 'apps-row.js', src: '  if (phone === undefined) phone = vw < 600;\n' },
    H_ph: { file: 'harness.js', src: '  const ph = vw < 600;\n' },
    H_margin_phone: { file: 'harness.js', src: '  const margin = vw < 600 ? 16 : 24;\n  const phone = vw < 600;\n' },
  };
  {
    const missing = [];
    for (const [k, o] of Object.entries(OLD2)) {
      let txt = null;
      try { txt = execFileSync('git', ['-C', path.join(HERE, '..'), 'show', `${OLD2_REV}:${o.file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch (_) { }
      const n = txt == null ? -1 : txt.split(o.src).length - 1;
      if (n !== 1) missing.push(`${k} (${o.file}: ${n < 0 ? 'git show failed' : n + 'x'})`);
    }
    report(missing.length === 0, `(E) the ${Object.keys(OLD2).length} old inline predicate sites found verbatim (once each) in ${OLD2_REV} (${missing.length ? 'MISSING: ' + missing.join(', ') : 'ok'})`);
  }
  const oldTouch = new Function('return (navigator.maxTouchPoints || 0) > 0;');   // zp-landing.js:222 @ 1f8338b, same global scope
  const oldWidth = new Function('vw', 'return vw < 600;');                         // apps-row.js:23 / harness.js:610,787,788 @ 1f8338b
  const navSaved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const setNav = (v) => { delete globalThis.navigator; if (v !== '__none__') Object.defineProperty(globalThis, 'navigator', { value: v, configurable: true, writable: true }); };
  const restoreNav = () => { delete globalThis.navigator; if (navSaved) Object.defineProperty(globalThis, 'navigator', navSaved); };
  const outcome = (f) => { try { return 'v:' + JSON.stringify(f()); } catch (e) { return 'throws ' + (e && e.constructor && e.constructor.name); } };
  const NAVS = ['__none__', undefined, null, {}, ...[0, 1, 5, 10, -1, 0.5, NaN, null, undefined, '2', '0', '', true, false, Infinity].map((m) => ({ maxTouchPoints: m })),
    { get maxTouchPoints() { throw new Error('getter throws'); } }];
  const WIDTHS = [NaN, -Infinity, Infinity, -1, 0, 320, 390, 393, 599, 599.5, 599.999, 600, 600.001, 600.5, 601, 768, 1024, 1280, 1920, 2560, '599', '600', null, undefined];
  for (let v = 0; v <= 2600; v += 0.5) WIDTHS.push(v);
  const checkPred = async (src) => {
    const bad = [];
    let D;
    try { D = await freshImport(src); } catch (e) { return [`import threw ${e.message}`]; }
    if (typeof D.hasTouchPoints !== 'function') bad.push('hasTouchPoints missing');
    if (typeof D.widthOnlyPhone !== 'function') bad.push('widthOnlyPhone missing');
    if (bad.length) return bad;
    for (const nv of NAVS) {
      setNav(nv);
      const o = outcome(oldTouch), n = outcome(() => D.hasTouchPoints());
      const label = nv === '__none__' ? '(none)' : nv && Object.getOwnPropertyDescriptor(nv, 'maxTouchPoints')?.get ? '{ throwing getter }' : outcome(() => nv);
      if (o !== n) bad.push(`navigator ${label}: hasTouchPoints ${n} but old ${o}`);
    }
    // live: read at call time, not cached at import
    setNav({ maxTouchPoints: 0 }); const a = D.hasTouchPoints(); setNav({ maxTouchPoints: 5 }); const b = D.hasTouchPoints();
    if (!(a === false && b === true)) bad.push(`hasTouchPoints is not read live (0 -> ${a}, 5 -> ${b})`);
    restoreNav();
    for (const w of WIDTHS) { const o = outcome(() => oldWidth(w)), n = outcome(() => D.widthOnlyPhone(w)); if (o !== n) bad.push(`widthOnlyPhone(${JSON.stringify(w)}) ${n} but old ${o}`); }
    return bad;
  };
  {
    const bad = await checkPred(null);
    report(bad.length === 0, `(E) hasTouchPoints() equals zp-landing's old \`(navigator.maxTouchPoints || 0) > 0\` (value AND throw, ${NAVS.length} navigators incl. none / throwing getter; read live) and widthOnlyPhone(vw) equals the old \`vw < 600\` on ${WIDTHS.length} widths (${bad.length ? bad.length + ' mismatch(es): ' + bad.slice(0, 4).join(' | ') : '0 mismatches'})`);
  }
  const DRIFT2 = [
    ['hasTouchPoints wrapped in try/catch (throw behaviour changed)', (s) => s.replace('  return (navigator.maxTouchPoints || 0) > 0;\n', '  try { return (navigator.maxTouchPoints || 0) > 0; } catch (_) { return false; }\n')],
    ['hasTouchPoints = TOUCH_INPUT (merged with Q2)', (s) => s.replace('  return (navigator.maxTouchPoints || 0) > 0;\n', '  return TOUCH_INPUT;\n')],
    ['widthOnlyPhone <= 600', (s) => s.replace('  return vw < 600;\n', '  return vw <= 600;\n')],
    ['widthOnlyPhone = PHONE_TIER (merged with Q1)', (s) => s.replace('  return vw < 600;\n', '  return PHONE_TIER;\n')],
  ];
  for (const [name, edit] of DRIFT2) {
    const d = edit(devSrc);
    if (d === devSrc) { report(false, `(E) drift "${name}": the plant did not apply (stale self-test)`); continue; }
    const bad = await checkPred(d);
    report(bad.length > 0, `(E) drift "${name}" is caught: ${bad.length} mismatch(es)${bad.length ? ', e.g. ' + bad[0] : ''}`);
  }
}

// ---------- (D) browser ----------
const loadPlaywright = () => {
  for (const base of ['/workspace/website/shared-tools/node-checks/', root + '/', process.cwd() + '/']) {
    const req = createRequire(base + 'x.js');
    for (const n of ['playwright', 'playwright-core']) { try { return req(n); } catch (_) { } }
  }
  return null;
};
const browserCandidates = () => {
  const out = [];
  const pw = path.join(os.homedir(), '.cache', 'ms-playwright');
  try {
    const dirs = fs.readdirSync(pw).sort((a, b) => (+b.split('-').pop() || 0) - (+a.split('-').pop() || 0));
    for (const d of dirs) if (/^chromium-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-linux64', 'chrome'));
    for (const d of dirs) if (/^chromium_headless_shell-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
  } catch (_) { }
  out.unshift('/usr/bin/google-chrome', '/usr/bin/chromium');
  return out.filter((p) => fs.existsSync(p));
};
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml' };
const serve = () => new Promise((res) => {
  const srv = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    let f = path.join(root, p);
    if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (_) { }
    fs.readFile(f, (e, b) => {
      if (e) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b);
    });
  });
  srv.listen(0, '127.0.0.1', () => res(srv));
});

// In-page probe (check code only, injected with addInitScript; not a site global): every frame from the guitar's boot-ready frame,
// the light signature = visible lights the camera layer sees (what three.js counts when it builds programs), by type, plus shadow
// casters; the first frame's program ids; each change of the signature is kept.
const PROBE = () => {
  const P = { pre: null, sigs: [], err: null, frames: 0 };
  window.t640uDeviceProbe = P;
  const snap = () => {
    const d = window.__dbg, by = {}; let shadows = 0;
    d.scene.traverseVisible((o) => { if (o.isLight && o.layers.test(d.camera.layers)) { by[o.type] = (by[o.type] || 0) + 1; if (o.castShadow) shadows++; } });
    const keys = Object.keys(by).sort();
    // each scene material's current program (three.js renderer.properties): a light-count change gives the SAME material a new program
    const mats = {};
    d.scene.traverse((o) => { for (const m of [].concat(o.material || [])) { const cp = d.renderer.properties.get(m).currentProgram; if (cp) mats[m.uuid] = cp.id; } });
    return { sig: keys.map((k) => `${k}:${by[k]}`).join(',') + ` shadows:${shadows}`, progs: d.renderer.info.programs.map((p) => p.id), mats, slots: (window.__amp7Slots || []).length, amp: !!window.__amp7Shown };
  };
  P.snap = snap;
  const loop = () => {
    try {
      const d = window.__dbg;
      if (d && d.renderer && d.scene && window.__zgBoot && window.__zgBoot.ready) {
        const s = snap(); P.frames++;
        if (!P.pre) P.pre = s;
        const last = P.sigs[P.sigs.length - 1];
        if (!last || last.sig !== s.sig) P.sigs.push({ sig: s.sig, amp: s.amp, slots: s.slots, t: Math.round(performance.now()) });
      }
    } catch (e) { P.err = String(e && e.message || e); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
};

if (NO_BROWSER) info('(D) browser skipped (--no-browser)');
else {
  const PW = loadPlaywright();
  if (!PW) report(false, '(D) Playwright not found (node-checks / playwright-core)');
  else {
    const srv = await serve();
    const port = srv.address().port;
    const args = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'];
    const within = (ms, p, what) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${what}: no answer in ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(t)); };
    const lines = { fine: [], coarse: [] };
    const flush = () => { for (const k of Object.keys(lines)) { for (const l of lines[k]) console.log(l); lines[k] = []; } };
    setTimeout(() => { flush(); console.log('FAIL (D) watchdog: the browser cases did not finish in 170 s'); console.log('FAIL t640u-device-one-source'); process.exit(1); }, 170000).unref();
    let browser = null;
    const runCase = async (tag, ctxOpts, wantCoarse, wantSlots) => {
      const rep = (ok, msg) => { if (!ok) fail = true; lines[tag].push(`${ok ? 'PASS' : 'FAIL'} ${msg}`); };
      const log = (msg) => lines[tag].push(`info ${msg}`);
      let ctx = null;
      try {
        ctx = await within(15000, browser.newContext(ctxOpts), 'newContext');
        await ctx.addInitScript(PROBE);
        const page = await within(15000, ctx.newPage(), 'newPage');
        page.setDefaultTimeout(20000);
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await within(35000, page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 30000 }), 'goto');
        const mq = await page.evaluate(() => ({ coarse: matchMedia('(pointer: coarse)').matches, touch: 'ontouchstart' in window }));
        rep(mq.coarse === wantCoarse, `(D ${tag}) emulation: matchMedia('(pointer: coarse)') = ${mq.coarse} (want ${wantCoarse}); 'ontouchstart' in window = ${mq.touch}`);
        let shown = true;
        try { await within(140000, page.waitForFunction(() => window.__amp7Shown === true && window.t640uDeviceProbe && window.t640uDeviceProbe.pre, null, { timeout: 135000, polling: 500 }), 'amp shown'); }
        catch (_) { shown = false; }
        rep(shown, `(D ${tag}) the amp was added and shown (window.__amp7Shown)`);
        if (shown) await page.waitForTimeout(3000);
        const r = await within(15000, page.evaluate(() => { const P = window.t640uDeviceProbe; const end = P.snap(); return { pre: P.pre, sigs: P.sigs, end, err: P.err, frames: P.frames }; }), 'probe');
        log(`(D ${tag}) boot-ready: lights ${r.pre ? r.pre.sig : 'n/a'}, AMP7 slots ${r.pre ? r.pre.slots : 'n/a'}, programs ${r.pre ? r.pre.progs.length : 'n/a'}; end: lights ${r.end.sig}, slots ${r.end.slots}, programs ${r.end.progs.length}; ${r.frames} frames probed; signature changes ${JSON.stringify(r.sigs)}`);
        rep(!r.err, `(D ${tag}) probe ran without error${r.err ? ': ' + r.err : ''}`);
        rep(!!r.pre && r.pre.slots === wantSlots, `(D ${tag}) AMP7 light slots at boot-ready = ${r.pre ? r.pre.slots : 'n/a'} (want ${wantSlots}: 2 spot + ${wantSlots - 2} point, the old formula's count)`);
        rep(!!r.pre && r.sigs.length === 1 && r.end.sig === r.pre.sig && r.end.amp, `(D ${tag}) scene light signature identical on every frame from boot-ready to amp shown + 3 s (${r.sigs.length} distinct; ${r.pre ? r.pre.sig : 'n/a'} -> ${r.end.sig})`);
        const gone = r.pre ? r.pre.progs.filter((id) => !r.end.progs.includes(id)) : ['n/a'];
        rep(!!r.pre && gone.length === 0, `(D ${tag}) all ${r.pre ? r.pre.progs.length : 0} programs present at boot-ready are still in renderer.info.programs after the amp (${gone.length} gone; ${r.end.progs.length - (r.pre ? r.pre.progs.length : 0)} added)`);
        const preM = r.pre ? Object.entries(r.pre.mats) : [], kept = preM.filter(([u]) => u in r.end.mats), moved = kept.filter(([u, id]) => r.end.mats[u] !== id);
        rep(!!r.pre && preM.length > 0 && kept.length > 0 && moved.length === 0, `(D ${tag}) no recompile: each of the ${kept.length} boot-ready materials still in the scene (of ${preM.length}) uses the same program after the amp (${moved.length} switched to a new program)`);
        rep(errors.length === 0, `(D ${tag}) no uncaught page errors (${errors.length}${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''})`);
      } catch (e) { rep(false, `(D ${tag}) browser run: ${e.message.split('\n')[0]}`); }
      finally { if (ctx) await within(10000, ctx.close(), 'close').catch(() => { }); }
    };
    try {
      for (const exe of browserCandidates()) { try { browser = await PW.chromium.launch({ args, executablePath: exe }); break; } catch (_) { } }
      if (!browser) browser = await PW.chromium.launch({ args });
      await Promise.all([
        runCase('fine', { viewport: { width: 1280, height: 800 } }, false, 3),
        runCase('coarse', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, true, 2),
      ]);
    } catch (e) { report(false, '(D) browser launch: ' + e.message.split('\n')[0]); }
    finally {
      flush();
      try { if (browser) await within(15000, browser.close(), 'browser.close'); } catch (_) { }
      try { srv.closeAllConnections(); } catch (_) { }
      await new Promise((r) => srv.close(r));
    }
  }
}

console.log(`${fail ? 'FAIL' : 'PASS'} t640u-device-one-source`);
process.exit(fail ? 1 : 0);
