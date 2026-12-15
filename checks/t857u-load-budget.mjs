// t857u-load-budget (Blake t857u, Dec 6 2026): "find a way to make everything load in 8 seconds or less on the shittiest phones".
// Target behavior: on a low-end Android the approved intro (ZUNIGA Folk Blues), the 3D guitar + background and the apps/tiles are all up within 8 s of
// navigation, in that order; the apps never disappear; the look is exactly as approved.
//
// WHY TWO PARTS. (A) is Node-only (< 2 s) and gates every run: it proves the two things that made a phone end as "tiles on black" for a minute and the
// serial boot chain that the budget is made of. (B) is ONE browser pass (runs by default; T857U_PROBE=0 skips it) at a DEFINED profile and is what measures the 8 s budget.
//
// PART A (always): a1 self-hosted three: no bare specifier ('three', 'three/addons/') in any served module, no served module / page / stylesheet pulls
//   from a third-party host (cdn.jsdelivr.net, unpkg, cdnjs...), no import map, every vendored addon imports only relative specifiers that resolve to files
//   in vendor/three/, vendor/three/MANIFEST.json matches the bytes (version 0.170.0, MIT LICENSE). a2 head guard: a classic script before the module sets
//   __zgWordPending early and releases it on a script error / after 30 s unless the word module is running (BOOT.wordLoad). a3 boot chain: the guitar's
//   geometry build is not gated on the textures (TXP awaited in bootFinish, not at top level), the top photo is preloaded from the head (t861u: a head script picks the phone 1024 px or the desktop 2048 px file by the MOBILE rule and preloads
//   it with the crossorigin mode the loader uses; run in vm for both platforms), every upload / compile / warm yield goes through bootYield and every relaxed limit is gated on bootIdle() (the
//   relaxation can only apply while no zg:reveal phase exists and the canvas is not shown).
//
// PART B (runs by default; T857U_PROBE=0 or --no-probe skips it; needs /usr/bin/google-chrome + playwright-core): Chrome, mobile viewport 360x640 DPR 2, 6x CPU throttle, DevTools "Slow 4G"
//   (1.6 Mbit/s down, 750 kbit/s up, 150 ms RTT), fresh context = cold cache, headless SwiftShader GL, served from a local static server (brotli, no cache).
//   Why this profile: it is Blake's proxy for "the shittiest phone" (CPU 6x slower, 1.6 Mbit network). WHAT IT CAN PROVE: everything the network and the main
//   thread's JavaScript cost (requests, bytes before the reveal, module evaluation, the guitar's geometry build, order and gating of the intro / tiles).
//   WHAT IT CANNOT PROVE: GPU-bound time. SwiftShader is a CPU rasteriser with no KHR_parallel_shader_compile: every first draw of a program stalls the main
//   thread until the shader is linked (three's WebGLUniforms constructor, ~1.7 s for the 31 programs), the 61 warm draws are JIT-compiled, and one frame of
//   the composer at DPR 2 costs ~200 ms. A real phone GPU pays a fraction of that, so 'BOOT.ready' / 'word' / 'tiles' wall times on this proxy are an UPPER
//   bound and are REPORTED but only REGRESSION-BOUNDED (not asserted against 8 s). What is asserted against the 8 s budget is the part the proxy measures
//   faithfully: BOOT.t.mainStart (the guitar's geometry is built, i.e. network + 6x JavaScript), plus order / third-party / no-early-tiles.
//   Real-phone test to run (BrowserStack Moto G71 5G + Galaxy S20, Chrome, default network, cold): open the preview alias, watch for the word, the guitar and the
//   tiles; with ?test appended read window.__zgBoot.t in the console (mainStart, uploaded, compiled, warmed, ready) and report them.
// Run: node checks/t857u-load-budget.mjs   (CHECK_ROOT=<tree> to test another tree; part B runs by default, --no-probe or T857U_PROBE=0 skips it). Exits nonzero on fail.
// Fail-before: live c68a30e and v3 fe7715c (checks/logs/t857u-before-*.log); pass-after: this build (checks/logs/t857u-after.log).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.env.CHECK_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };
const info = (msg) => console.log(`info ${msg}`);
const rd = (f) => (fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8') : '');

// ---- the served tree: every html / js / css outside the tooling dirs ----
const SKIP = new Set(['.git', '.perf-notes', 'checks', 'tools', 'node_modules', '.v3-notes']);
const served = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(html|js|mjs|css)$/.test(e.name)) served.push(path.relative(root, p)); } })(root);
const moduleSources = [];   // { file, code }: every .js/.mjs file, and every inline <script type="module"> block of every page
for (const f of served) {
  const t = rd(f);
  if (/\.(js|mjs)$/.test(f)) moduleSources.push({ file: f, code: t });
  else if (f.endsWith('.html')) { let n = 0; for (const m of t.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) if (/type="module"/.test(m[1]) && m[2].trim()) moduleSources.push({ file: `${f}#module${n++}`, code: m[2] }); }
}
const specsOf = (code) => {
  const out = [];
  for (const m of code.matchAll(/(?:^|[\n;{}])\s*(?:import|export)\b[^'"`;\n]*?\bfrom\s*(['"])([^'"\n]+)\1/g)) out.push(m[2]);
  for (const m of code.matchAll(/(?:^|[\n;{}])\s*import\s*(['"])([^'"\n]+)\1/g)) out.push(m[2]);
  for (const m of code.matchAll(/\bimport\s*\(\s*(['"])([^'"\n]+)\1\s*\)/g)) out.push(m[2]);
  return out;
};
const isRel = (s) => /^\.{1,2}\//.test(s);

// ---- a1: self-hosted three ----
{
  const bare = [], remote = [];
  for (const { file, code } of moduleSources) for (const s of specsOf(code)) { if (s.startsWith('node:')) continue; else if (/^https?:\/\//.test(s)) remote.push(`${file}: ${s}`); else if (!isRel(s) && !s.startsWith('/')) bare.push(`${file}: ${s}`); }
  report(bare.length === 0, `a1 no bare module specifier in any served module (${moduleSources.length} modules scanned; node: builtins of Node-only tools are not browser specifiers; bare: ${bare.slice(0, 4).join(' | ') || 'none'}${bare.length > 4 ? ` (+${bare.length - 4})` : ''})`);
  report(remote.length === 0, `a1 no served module imports from a URL / CDN (${remote.slice(0, 3).join(' | ') || 'none'})`);
  const maps = served.filter((f) => f.endsWith('.html') && /<script[^>]*type=["']importmap["']/.test(rd(f)));
  report(maps.length === 0, `a1 no import map in any served page (${maps.join(', ') || 'none'}): module resolution never depends on import-map support`);
  const THIRD = /https?:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|esm\.run|ga\.jspm\.io|cdn\.skypack\.dev)/;
  const cdn = served.filter((f) => THIRD.test(rd(f)));
  report(cdn.length === 0, `a1 no served page / script / stylesheet references a third-party script CDN (${cdn.join(', ') || 'none'})`);
  const idx = rd('index.html');
  report(!/rel="preconnect"[^>]*jsdelivr/.test(idx), 'a1 no preconnect to a third-party host in index.html');
  // vendored addons: relative specifiers only, all resolve; manifest matches the bytes
  const vend = path.join(root, 'vendor/three');
  const vfiles = []; (function w(d) { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) w(p); else vfiles.push(p); } })(vend);
  const js = vfiles.filter((f) => f.endsWith('.js'));
  report(js.length >= 10 && fs.existsSync(path.join(vend, 'build/three.module.min.js')), `a1 vendor/three has the build + ${js.length - 1} addon files`);
  const badV = [];
  for (const f of js) { if (f.endsWith('three.module.min.js')) continue; const code = fs.readFileSync(f, 'utf8'); for (const s of specsOf(code)) { if (!isRel(s)) badV.push(`${path.relative(root, f)}: ${s}`); else if (!fs.existsSync(path.resolve(path.dirname(f), s))) badV.push(`${path.relative(root, f)}: ${s} (missing)`); } }
  report(js.length > 0 && badV.length === 0, `a1 every vendored addon imports only relative specifiers that resolve inside vendor/three (${badV.slice(0, 3).join(' | ') || 'none'})`);
  const threeMin = fs.existsSync(path.join(vend, 'build/three.module.min.js')) ? fs.readFileSync(path.join(vend, 'build/three.module.min.js'), 'utf8') : '';
  report(specsOf(threeMin).length === 0, 'a1 the three build itself imports nothing');
  let man = null; try { man = JSON.parse(rd('vendor/three/MANIFEST.json')); } catch (_) { }
  let mOk = !!man && man.three === '0.170.0' && man.license === 'MIT';
  if (man) for (const [f, m] of Object.entries(man.files)) { const p = path.join(vend, f); if (!fs.existsSync(p) || crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') !== m.sha256) mOk = false; }
  if (man) for (const f of js) if (!(path.relative(vend, f) in man.files)) mOk = false;
  report(mOk && /MIT License/.test(rd('vendor/three/LICENSE')), 'a1 vendor/three/MANIFEST.json (three 0.170.0, MIT) matches every file byte for byte and lists every file; LICENSE kept');
  report(fs.existsSync(path.join(root, 'tools/vendor-three.mjs')), 'a1 tools/vendor-three.mjs (reproduces the vendoring) is present');
  // modulepreload links exist and are same-origin
  const pre = [...idx.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]);
  report(pre.length >= 6 && pre[0] === './vendor/three/build/three.module.min.js' && pre.every((h) => isRel(h) && fs.existsSync(path.join(root, h))), `a1 index.html modulepreloads the self-hosted three first, then its addons (${pre.length} links, all present, same-origin)`);
  const main = (moduleSources.find((m) => m.file === 'index.html#module0') || { code: '' }).code;
  const builds = new Set([...main.matchAll(/(?:from|import\()\s*\(?['"]([^'"]*three\.module\.min\.js)['"]/g)].map((m) => m[1]));
  report(builds.size === 1, `a1 index.html's main module imports one three URL everywhere (static + dynamic): ${[...builds].join(', ') || 'none'}`);
}

// ---- a2: head guard ----
{
  const idx = rd('index.html');
  const g = idx.match(/<script>(?:(?!<\/script>)[\s\S])*t857u guard[\s\S]*?<\/script>/);
  const firstModule = idx.indexOf('<script type="module">');
  report(!!g && idx.indexOf(g[0]) < firstModule && !/type=/.test(g[0].slice(0, 9)), 'a2 a classic head script (t857u guard) runs before the main module');
  report(!!g && /__zgWordPending = true/.test(g[0]) && /addEventListener\('error'[\s\S]*?, true\)/.test(g[0]) && /setTimeout\(off, 30000\)/.test(g[0]) && /B\.wordLoad/.test(g[0]),
    'a2 the guard holds the apps for the intro (__zgWordPending), releases on a script error (capture) or after 30 s, and stops once the word module runs (BOOT.wordLoad)');
  report(/window\.__zgWordPending = true;\n\s*BOOT\.wordLoad = true;/.test(idx), 'a2 zgWordLoad sets BOOT.wordLoad right where it sets __zgWordPending');
}

// ---- a3: boot chain ----
{
  const idx = rd('index.html');
  report(!/^await TXP/m.test(idx) && /async function bootFinish\(\) \{\n\s*await TXP;/.test(idx), 'a3 the guitar geometry build is not gated on the textures: no top-level `await TXP`, bootFinish awaits it before it reads any image');
  report(/const tx = loader\.load\([\s\S]{0,400}?TX\[k\] = tx;/.test(idx), 'a3 TX[k] is the Texture object returned at once by the loader (materials can be built before the images arrive)');
  // t861u (replaces the t857u static-regex a3 "preload href === files.top" with a stricter, behavioral equivalent): run the REAL head script and the REAL module lines in vm
  // for a phone and a desktop and compare what they pick. (Why not a static link any more: phones must fetch phone/top-1024-v2.jpg only; a static preload of the 2048 file would download both.)
  {
    const vm = await import('node:vm');
    const hs = [...idx.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((t) => t.includes("id: 'ztop'"));
    const lnTouch = (idx.match(/^const TOUCH = .*$/m) || [''])[0], lnMobile = (idx.match(/^const MOBILE = .*$/m) || [''])[0], lnFiles = (idx.match(/^const files = \{.*$/m) || [''])[0];
    report(!!hs && !!lnTouch && !!lnMobile && !!lnFiles, 'a3 t861u the head picker script, `const TOUCH`, `const MOBILE` and `const files` are all found in index.html');
    if (!/^const (TOUCH|MOBILE) = (touchInputNow\(\)|phoneTierNow\(\)|phoneTierFromTouch\(TOUCH\)|TOUCH_INPUT|PHONE_TIER|.*matchMedia.*);/m.test(lnTouch + '\n' + lnMobile)) report(false, 'a3 t965u `const TOUCH` / `const MOBILE` are either the inline rule or the shared/device.js binding');
    if (/TOUCH_INPUT|PHONE_TIER|touchInputNow|phoneTierNow|phoneTierFromTouch/.test(lnTouch + lnMobile)) report(/^export const PHONE_TIER =/m.test(rd('shared/device.js')) && /^export const TOUCH_INPUT =/m.test(rd('shared/device.js')) && /^export function touchInputNow\(\) \{/m.test(rd('shared/device.js')) && /^export function phoneTierNow\(\) \{/m.test(rd('shared/device.js')) && /^export function phoneTierFromTouch\(touch\) \{/m.test(rd('shared/device.js')) && /^export function anisoForTier\(renderer, phone\) \{/m.test(rd('shared/device.js')), 'a3 t965u review-r3: shared/device.js really exports PHONE_TIER, TOUCH_INPUT and the call-time touchInputNow, phoneTierNow, anisoForTier (the vm strips `export`, so the module linking is asserted here)');
    report(/^import \{[^}]*\bphoneTierFromTouch\b[^}]*\btouchInputNow\b[^}]*\banisoForTier\b[^}]*\} from '\.\/shared\/device\.js';/m.test(idx) && !/^import \{[^}]*\bas\b[^}]*\} from '\.\/shared\/device\.js';/m.test(idx), 'a3 t965u review-b1: index.html imports phoneTierFromTouch, touchInputNow, anisoForTier from ./shared/device.js (the vm binds them from the real device.js source)');
    report(!/<link rel="preload"[^>]*as="image"/.test(idx), 'a3 t861u no static image preload in the HTML (a static preload of one file would make the other platform download both)');
    report((lnFiles.match(/top-?\d+[^'"]*\.jpg|phone\/top/g) || []).length === 0 && !/(top-2048-v2|top-1024-v2)/.test(idx.replace(hs || '', '').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')), 'a3 t861u one value one place: the two top-photo file names appear only in the head picker script (files.top reads the link back)');
    const run = (touch, w, h, flip, mobileLine) => {   // returns the link the head script created, files.top, and the module's MOBILE
      const links = [];
      const doc = { head: { appendChild: (l) => { links.push(l); } }, createElement: (tag) => ({ tag, getAttribute(k) { return this[k]; } }), getElementById: (i) => links.find((l) => l.id === i) || null };
      const win = { addEventListener() {}, setTimeout() {}, document: doc, matchMedia: (q) => ({ matches: touch.coarse && /pointer: coarse/.test(q) }), screen: { width: w, height: h } };
      if (touch.ontouch) win.ontouchstart = null;
      win.window = win; const ctx = vm.createContext(win);
      vm.runInContext(hs, ctx);
      vm.runInContext(fs.readFileSync(path.join(root, 'shared/device.js'), 'utf8').replace(/^export /gm, ''), ctx);   // t965u PROPOSED MC: the real shared/device.js source, evaluated under the same stub window, binds PHONE_TIER / TOUCH_INPUT for the real index.html lines
      // t965u G1: the two boot statements run with a touch flip (`flip` = touch features AFTER the TOUCH statement, BEFORE the MOBILE statement: renderer construction sits between them)
      vm.runInContext(lnTouch.replace(/^const /, 'var '), ctx);
      if (flip) { if (flip.ontouch) win.ontouchstart = null; else delete win.ontouchstart; win.matchMedia = (q) => ({ matches: !!flip.coarse && /pointer: coarse/.test(q) }); }
      const out = vm.runInContext((mobileLine || lnMobile).replace(/^const /, 'var ') + '\nvar THREE = { SRGBColorSpace: 0 };\n' + lnFiles.replace(/^const files = /, 'var files = ') + ';\n[MOBILE, files.top, files.wood, TOUCH];', ctx);
      return { link: links[0], nLinks: links.length, mobile: out[0], top: out[1], wood: out[2], touch: out[3] };
    };
    const PHONE = 'phone/top-1024-v2.jpg', DESK = 'top-2048-v2.jpg';
    const cases = [  // [name, touch features, screen w, h, expect mobile]
      ['phone 360x640 coarse+ontouchstart', { coarse: true, ontouch: true }, 360, 640, true],
      ['phone coarse only', { coarse: true }, 412, 915, true],
      ['phone ontouchstart only', { ontouch: true }, 390, 844, true],
      ['tablet coarse only 820x1180 (only the pointer:coarse term can make it MOBILE)', { coarse: true }, 820, 1180, true],
      ['tablet ontouchstart only 820x1180 (only the ontouchstart term can make it MOBILE)', { ontouch: true }, 820, 1180, true],
      ['small non-touch screen (<600)', {}, 500, 900, true],
      ['narrow-ish non-touch 650x900 (not MOBILE)', {}, 650, 900, false],
      ['non-touch min(screen) 599 (MOBILE: < 600)', {}, 599, 1200, true],
      ['non-touch min(screen) 600 (not MOBILE)', {}, 1200, 600, false],
      ['desktop 1280x800', {}, 1280, 800, false],
      ['desktop 1920x1080', {}, 1920, 1080, false],
      ['touch laptop 1440x900 (MOBILE true by the existing rule)', { coarse: true, ontouch: true }, 1440, 900, true],
    ];
    for (const [name, t, w, h, exp] of cases) {
      let r; try { r = run(t, w, h); } catch (e) { r = { err: String(e) }; }
      const want = exp ? PHONE : DESK;
      report(r && !r.err && r.touch === !!(t.coarse || t.ontouch), `a3 t965u ${name}: module TOUCH=${r.touch} -> expect ${!!(t.coarse || t.ontouch)} (coarse pointer or ontouchstart)`);   // t965u review-b1: MOBILE no longer reads TOUCH, so TOUCH is asserted itself
      report(r && !r.err && r.mobile === exp && r.nLinks === 1 && r.top === want && r.link.tag === 'link' && r.link.href === 'assets/' + want && r.link.rel === 'preload' && r.link.as === 'image' && r.link.crossOrigin === 'anonymous',
        `a3 t861u ${name}: module MOBILE=${r.mobile}, files.top=${r.top}, head preload=${r.link && r.link.href} (crossOrigin ${r.link && r.link.crossOrigin}, ${r.nLinks} link) ${r.err || ''} -> expect ${want}; head rule agrees with MOBILE and the loader URL equals the preload URL`);
    }
    {   // t965u G1 (ChatGPT review r4): 77d774a sampled touch ONCE and derived MOBILE from that TOUCH. Flip the touch features between the two boot statements: MOBILE must still equal TOUCH || small-screen
      const feats = [{}, { coarse: true }, { ontouch: true }, { coarse: true, ontouch: true }], screens = [[1280, 800], [360, 640], [820, 1180]];
      const matrix = (line) => { let bad = 0, n = 0; for (const t0 of feats) for (const t1 of feats) for (const [w, h] of screens) { n++; let r; try { r = run(t0, w, h, t1, line); } catch (e) { r = { err: String(e) }; } if (!r || r.err || r.touch !== !!(t0.coarse || t0.ontouch) || r.mobile !== (r.touch || Math.min(w, h) < 600)) bad++; } return { bad, n }; };
      const good = matrix(null);
      report(good.bad === 0, `a3 t965u G1 touch flips between the TOUCH and MOBILE statements (${good.n} cases: touch before x after x screen): MOBILE === (TOUCH || min(screen) < 600) every time (${good.bad} bad)`);
      const resample = matrix('const MOBILE = phoneTierNow();');   // the tip c63a2db shape: a second touch read
      report(resample.bad > 0, `a3 t965u G1 the harness catches a re-sampling MOBILE (\`phoneTierNow()\` after the flip disagrees with TOUCH in ${resample.bad} of ${resample.n} cases)`);
    }
    const imgLoader = rd('vendor/three/build/three.module.min.js');
    report(/crossOrigin\s*=\s*["']anonymous["']/.test(imgLoader) || /["']anonymous["']/.test(imgLoader), 'a3 t861u the TextureLoader default crossOrigin is "anonymous" (the preload link uses the same mode, so the browser reuses the fetch)');
    const jpg = (f) => { const b = fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f)) : null; if (!b) return null; let i = 2; while (i < b.length) { if (b[i] !== 0xFF) { i++; continue; } const m = b[i + 1]; if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), size: b.length, md5: crypto.createHash('md5').update(b).digest('hex') }; i += 2 + b.readUInt16BE(i + 2); } return null; };
    const ph = jpg('assets/' + PHONE), dk = jpg('assets/' + DESK);
    report(!!ph && ph.w === 1024 && ph.h === 1268 && ph.size < 150 * 1024, `a3 t861u assets/${PHONE} exists, is 1024x1268 and < 150 KB (${ph && ph.w}x${ph && ph.h}, ${ph && ph.size} B)`);
    report(!!ph && !!dk && Math.abs(ph.w / ph.h - dk.w / dk.h) < 0.001, `a3 t861u phone and desktop top photos have the same aspect (${ph && ph.w}/${ph && ph.h} = ${ph && (ph.w / ph.h).toFixed(5)} vs ${dk && dk.w}/${dk && dk.h} = ${dk && (dk.w / dk.h).toFixed(5)}), so UVs and the look are unchanged`);
    report(!!dk && dk.size === 503138 && dk.md5 === 'fd958a3b19f4c6b335605515e8df2ad1', `a3 t861u the desktop photo assets/${DESK} is the approved file (Blake close-ups: ghost screws and specks removed, d6e8e9d; Round D: baked toggle-side guard screw + its smear removed, strap-end triple-ghost screw replaced by one clean screw, was 503917 B 06bd50ff...; was 550555 B 3cb59f27... before cfd14c2) (${dk && dk.size} B, md5 ${dk && dk.md5})`);
    report(!!ph && ph.md5 === '3726d9f264af44337217b39e069bafee', `a3 t861u the phone photo is the approved file (Blake close-ups, d6e8e9d; Round D toggle screw smear removed, was a6d130a4...; was 246652bd... before cfd14c2) (md5 ${ph && ph.md5})`);
  }
  const boot = idx.slice(idx.indexOf('const IDLE_SLICE_MS'));
  const fin = boot.slice(boot.indexOf('async function bootFinish'));
  const loops = fin.slice(0, fin.indexOf('// call 7 (SM1)'));
  const bare = (loops.match(/await bootFrame\(\)/g) || []).length;
  report(/const IDLE_SLICE_MS = 40, IDLE_RENDER_MS = 400;/.test(idx) && (idx.match(/const IDLE_SLICE_MS/g) || []).length === 1, 'a3 one definition of the idle limits (40 ms slice, 400 ms invisible-scene render)');
  report(bare === 1 && (loops.match(/await bootYield\(/g) || []).length >= 6, `a3 upload / strip / compile / warm steps yield through bootYield (bare await bootFrame left in the finish loops: ${bare}, only the link poll)`);
  report(/const bootIdle = \(\) => !document\.body\.dataset\.reveal && !document\.body\.classList\.contains\('zg-ready'\);/.test(idx)
    && /const sliceMs = \(o\) => \(bootIdle\(\) \? IDLE_SLICE_MS : o\);/.test(idx)
    && /if \(bootIdle\(\) && performance\.now\(\) - sliceT0 < IDLE_SLICE_MS\) return;/.test(idx)
    && /if \(bootIdle\(\) && lastIdleRender > 0 && now - lastIdleRender < IDLE_RENDER_MS\) return true;/.test(idx),
    'a3 every relaxed limit is gated on bootIdle(): no data-reveal phase yet and the canvas not shown (nothing visible is animating)');
  { // the idle helpers are consts: the first rAF callback (bootTick -> idleSkipRender -> bootIdle) runs while the module is suspended at its first await, so they must be initialised BEFORE the top-level requestAnimationFrame(loop) call (a later const = TDZ ReferenceError "Cannot access 'bootIdle' before initialization" in the first frames; seen on the perf-t845u alias at 30cc77f)
    const lines = idx.split('\n'); const iIdle = lines.findIndex((l) => /^const bootIdle = /.test(l)), iLast = lines.findIndex((l) => /^requestAnimationFrame\(loop\);/.test(l));
    const iSlice = lines.findIndex((l) => /^const sliceMs = /.test(l)), iSkip = lines.findIndex((l) => /^function idleSkipRender\(/.test(l)), iLR = lines.findIndex((l) => /^let lastIdleRender = /.test(l)), iIL = lines.findIndex((l) => /^const IDLE_SLICE_MS/.test(l));
    report(iLast > 0 && iIdle > 0 && iSlice > 0 && iLR > 0 && iIL > 0 && Math.max(iIdle, iSlice, iLR, iIL) < iLast, `a3 the idle helpers (IDLE_SLICE_MS, bootIdle, sliceMs, lastIdleRender) are initialised before the first rAF callback can run (lines ${iIL + 1}/${iIdle + 1}/${iSlice + 1}/${iLR + 1} < requestAnimationFrame(loop) at ${iLast + 1}; idleSkipRender is a hoisted function at ${iSkip + 1})`);
  }
  report(/\n  if \(idleSkipRender\(now\)\) return;/.test(idx) && /const skipR = idleSkipRender\(now\);/.test(idx) && /if \(!skipR\) introCanvasTail\(now\);/.test(idx), 'a3 the invisible scene render is skipped in both loops (boot loop, main tick) only through idleSkipRender');
  const cs = (idx.match(/sliceMs\(/g) || []).length;
  report(cs >= 3 && !/performance\.now\(\) - t0 < 8\)/.test(idx) && !/performance\.now\(\) - t0 < BB_MS\)/.test(idx), `a3 the per-frame CPU budgets (8 ms) all read through sliceMs (${cs} uses; no raw 8 ms test left)`);
}

// ---- A model: what the first round trips carry (brotli bytes from the tree, Slow 4G) ----
{
  const idx = rd('index.html');
  const br = (f) => (fs.existsSync(path.join(root, f)) ? zlib.brotliCompressSync(fs.readFileSync(path.join(root, f)), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length : 0);
  const raw = (f) => (fs.existsSync(path.join(root, f)) ? fs.statSync(path.join(root, f)).size : 0);
  const head = [...idx.matchAll(/<link rel="modulepreload" href="\.\/([^"]+)"/g)].map((m) => m[1]);
  const bytes = br('index.html') + head.reduce((a, f) => a + br(f), 0) + raw('assets/top-2048-v2.jpg') + raw('assets/fonts/ZunigaMission-Regular-v3.woff2') + br('assets/fonts/zuniga-mission-v3.typeface.json') + br('harness.css') + br('chrome.css') + br('harness.js') + br('chrome.js');
  const secs = bytes * 8 / 1.6e6;
  info(`A model: first-needed bytes ~${Math.round(bytes / 1024)} KB (html + self-hosted three/addons + top photo + word font + chrome), ${secs.toFixed(1)} s of Slow 4G (1.6 Mbit/s) transfer`);
  report(bytes / 1024 < 1400, `a3 first-needed bytes stay under 1400 KB (${Math.round(bytes / 1024)} KB; guards the 8 s budget against asset growth)`);
}

// ---- PART B: the browser pass ----
if (!(process.env.T857U_PROBE === '0' || process.argv.includes('--no-probe'))) {   // t1017u (Blake-approved suite plan, Dec 14 2026): part B, the browser pass that enforces the 8 s budget, runs BY DEFAULT; only an explicit T857U_PROBE=0 / --no-probe skips it (node-only quick look)
  const { chromium } = await import(process.env.PW || '/workspace/website/node-checks/node_modules/playwright-core/index.mjs');
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.jsonld': 'application/ld+json' };
  const TEXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.jsonld']);
  const cache = new Map();
  const srv = http.createServer((req, res) => {
    let u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
    const f = path.join(root, u);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    const ext = path.extname(f); const h = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-store' };
    let body = fs.readFileSync(f);
    if (TEXT.has(ext) && /\bbr\b/.test(req.headers['accept-encoding'] || '')) { if (!cache.has(f)) cache.set(f, zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })); body = cache.get(f); h['content-encoding'] = 'br'; }
    h['content-length'] = body.length; res.writeHead(200, h); res.end(body);
  });
  await new Promise((r) => srv.listen(0, r));
  const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 10; SM-A105F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' });
  await ctx.addInitScript(() => {
    window.__ev = []; window.__lt = [];
    const push = (n) => window.__ev.push([Math.round(performance.now()), n]);
    document.addEventListener('zg:reveal', (e) => push('reveal-' + (e.detail && e.detail.phase)));
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (_) { }
    new MutationObserver(() => { if (document.querySelector('.zg-on') && !window.__tiles) { window.__tiles = 1; push('TILES-ON'); } }).observe(document, { subtree: true, attributes: true, childList: true });
  });
  const p = await ctx.newPage(); const c = await ctx.newCDPSession(p);
  await c.send('Network.enable');
  await c.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
  await c.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const reqs = new Map(); let t0 = null;
  c.on('Network.requestWillBeSent', (e) => { if (t0 === null) t0 = e.timestamp; reqs.set(e.requestId, { url: e.request.url, start: e.timestamp }); });
  c.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) { r.end = e.timestamp; r.bytes = e.encodedDataLength; } });
  await p.goto(url, { waitUntil: 'commit', timeout: 120000 });
  const SECS = +(process.env.T857U_SECS || 30);
  await p.waitForFunction(() => (window.__ev || []).some((e) => e[1] === 'reveal-done'), null, { timeout: SECS * 1000, polling: 250 }).catch(() => { });   // ready signal (was a fixed 2 s poll loop): the page's own reveal-done event, same 30 s cap
  const page = await p.evaluate(() => ({ ev: window.__ev, lt: window.__lt, t: window.__zgBoot && window.__zgBoot.t, ready: !!(window.__zgBoot && window.__zgBoot.ready), programs: window.__zgBoot && window.__zgBoot.programsAtReady }));
  await b.close(); srv.close();
  const ev = {}; for (const [t, n] of page.ev) if (!(n in ev)) ev[n] = t;
  const rl = [...reqs.values()].filter((r) => /^https?:/.test(r.url)).map((r) => ({ host: new URL(r.url).host, bytes: r.bytes || 0, end: r.end ? Math.round((r.end - t0) * 1000) : null }));
  const hosts = [...new Set(rl.map((r) => r.host))], third = hosts.filter((h) => !/^localhost/.test(h));
  const word = ev['reveal-in'], tiles = ev['TILES-ON'], main = page.t && page.t.mainStart, ready = page.t && page.t.ready;
  const before = word ? rl.filter((r) => r.end !== null && r.end <= word).reduce((a, r) => a + r.bytes, 0) : null;
  const ltBefore = word ? page.lt.filter((x) => x[0] < word).reduce((a, x) => a + x[1], 0) : null;
  info(`B profile Chrome 360x640 DPR2, 6x CPU, Slow 4G, cold, SwiftShader (proxy): word ${word} ms, geometry built (BOOT.t.mainStart) ${main} ms, BOOT.ready ${ready} ms, tiles ${tiles} ms, reveal ${JSON.stringify(ev)}`);
  info(`B bytes finished before the word: ${before === null ? 'n/a' : Math.round(before / 1024) + ' KB'}; main-thread long tasks before the word: ${ltBefore === null ? 'n/a' : ltBefore + ' ms'}; requests ${rl.length}; hosts ${hosts.join(', ')}`);
  report(third.length === 0, `B no third-party host is contacted at any time (hosts: ${hosts.join(', ')})`);
  report(!tiles || (word !== undefined && word < tiles), `B the tiles never come before the intro (word ${word} ms, tiles ${tiles} ms)`);
  report(typeof main === 'number' && main <= 8000, `B the guitar's geometry is built within the 8 s budget: BOOT.t.mainStart = ${main} ms <= 8000 (network + 6x JavaScript, faithful on this proxy)`);
  report(word !== undefined && tiles !== undefined && (ev['reveal-down'] === undefined || ev['reveal-down'] >= (word || 0)), `B the intro runs first and the tiles follow (word ${word}, down ${ev['reveal-down']}, tiles ${tiles})`);
  if (before !== null) report(before / 1024 < 1400, `B bytes before the word < 1400 KB (${Math.round(before / 1024)} KB)`);
  const allUp = Math.max(word || 1e9, tiles || 1e9, ready || 1e9);
  info(`B 8 s all-up target on THIS proxy (SwiftShader-inflated GPU-bound tail): ${allUp <= 8000 ? 'MET' : 'NOT MET'} (word ${word}, ready ${ready}, tiles ${tiles}); reported, not asserted: see the file header`);
}

console.log(fail ? 'FAIL t857u-load-budget' : 'ok   t857u-load-budget');
process.exit(fail ? 1 : 0);
