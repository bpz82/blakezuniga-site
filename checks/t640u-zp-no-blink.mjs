// t640u-zp-no-blink (Blake ask t640u / pt640u Dec 1 2026 4:21 AM ET: "Scrolling up and down on that page makes it blink all weird and be
// buggy.") Preview branch only.
// ROOT CAUSE (from the code, iPhone Safari): on a swipe the iOS toolbar collapses / expands, so the visible height changes (100dvh).
// main (100dvh) -> #zp-hero resizes -> ResizeObserver -> requestAnimationFrame(resize) -> renderer.setSize(), which CLEARS the WebGL
// drawing buffer, and the old code redrew only `if (!raf)`. While the render loop runs (it always does outside reduced motion) raf is
// set, and the resize callback runs AFTER the loop's own render in the same frame, so a cleared (blank black) canvas was presented; the
// resize events repeat every frame during the toolbar animation = flicker. Meanwhile window 'resize' rewrote the layout CSS vars
// (font sizes) from innerHeight on every step, so the copy reflowed too. The canvas also had touch-action pan-y, so the swipe could
// start that scroll in the first place.
// Protects (all on the REAL zuniga-philosophy/zp-landing.js run in Node with a fake DOM + recording three.js, checks/t640u-zp-harness.mjs):
//   (1) iOS toolbar height jitter 844 -> 770 -> 844 -> 790 (window height + window 'resize'; the main / hero boxes follow it only if the page's
//       CSS says dvh): ZERO layout-var writes, ZERO setSize, ZERO pixel-ratio changes, no camera movement from it;
//   (2) every frame that calls setSize also calls render AFTER it (same frame); many resize notifications in one frame -> ONE setSize;
//       with the loop idle (reduced motion) a resize still ends in setSize + render;
//   (3) the pad title texture is never redrawn by a resize (fillText / needsUpdate counts unchanged);
//   (4) resizePlan(prev, next) (pure, zp-fit.js): sub-threshold changes ignored, real changes -> layout + refit + size + render;
//   (5) source / CSS: html + body overscroll-behavior none, no overflow hidden / clip on html or body (content really fits, proven by
//       fitLayout totalH <= h at 390x844, 375x667, 1440x900, 1280x800), canvas touch-action none, main touch-action without pan-y,
//       main height 100svh (no dvh), zp-landing.js never reads innerHeight / innerWidth for layout.
// Not provable without an iPhone: the real toolbar animation, GPU buffer presentation, real CSS layout sizes. The harness models the
// browser order (rAF callbacks run in registration order, a resize callback registered mid-frame runs after the loop's callback).
// Optional root: argv[2] or $CHECK_ROOT, else the repo root. Runs: Node (no browser). Runtime < 2 s. Exits nonzero on fail.
// Evidence (new check: FAIL before, PASS after): before (HEAD ebea31b files in a git-show HEAD ebea31b copy (kept outside the repo in zp-landing-notes/scratch-t640u/t640u-before-root)):
//   checks/logs/t640u-zp-no-blink-before.log -> FAIL; after: checks/logs/t640u-zp-no-blink-after.log -> PASS.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const checksDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(checksDir, '..'));
const ZP = 'zuniga-philosophy';
let fails = 0;
const t = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const rd = (rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return ''; } };
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const stripJs = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
const rule = (css, sel) => { const m = new RegExp(`(^|\\})\\s*${sel.replace(/[.#]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css); return m ? m[2] : ''; };

// ---------------- (4) pure resize decision ----------------
let FIT = {};
try { FIT = await import(pathToFileURL(path.join(root, ZP, 'zp-fit.js')).href); } catch (e) { FIT = { __err: e }; }
const hasPlan = typeof FIT.resizePlan === 'function';
t('zp-fit.js exports resizePlan(prev, next) and SIZE_EPS_PX', hasPlan && typeof FIT.SIZE_EPS_PX === 'number');
if (hasPlan) {
  const P = FIT.resizePlan, base = { w: 390, h: 844 };
  const none = (p) => !p.layout && !p.refit && !p.size && !p.render;
  t('resizePlan: first measurement (prev null) = layout + refit + size + render', (() => { const p = P(null, base); return p.layout && p.refit && p.size && p.render; })());
  t('resizePlan: identical box and sub-threshold jitter (<= SIZE_EPS_PX) -> nothing to do', none(P(base, { ...base })) && none(P(base, { w: 390, h: 844 + FIT.SIZE_EPS_PX })) && none(P(base, { w: 390 - FIT.SIZE_EPS_PX, h: 844 })));
  t('resizePlan: a real height or width change -> layout + refit + size + render (setSize always paired with a render)', [{ w: 390, h: 770 }, { w: 844, h: 390 }, { w: 390, h: 844 + FIT.SIZE_EPS_PX + 1 }].every((n) => { const p = P(base, n); return p.layout && p.refit && p.size && p.render; }));
  t('resizePlan: unmeasurable boxes (0 / NaN / null) are ignored', none(P(base, { w: 0, h: 0 })) && none(P(base, { w: NaN, h: 5 })) && none(P(base, null)));
}

// ---------------- (1)-(3) the real page, driven ----------------
const cssRaw = rd(ZP + '/zp-landing.css'), css = stripCss(cssRaw);
const mainRule = rule(css, 'main');
const dyn = /dvh/.test(mainRule) || (/height:\s*100vh/.test(mainRule) && !/svh/.test(mainRule)); // does the browser move main with the toolbar?
console.log(`     model: main height = ${dyn ? 'dynamic (dvh / vh): the toolbar moves main and the hero' : 'small viewport (svh): the toolbar does not move main or the hero'}`);
let H = null;
try { H = await import(pathToFileURL(path.join(checksDir, 't640u-zp-harness.mjs')).href); } catch (e) { console.log('harness error ' + e.message); }
const HERO0 = { w: 390, h: 448 }, MAIN0 = { w: 390, h: 844 };
const REDUCED = process.env.T640U_REDUCED === '1'; // child process: only the idle-loop scenario (one page per process)
const page = H && !REDUCED ? await H.bootPage(root, { hero: HERO0, main: MAIN0 }) : null;
if (!REDUCED) t('the real zp-landing.js loads and renders its first frame under the harness', !!page && !page.loadErr && page.ready, page && page.loadErr ? String(page.loadErr.message || page.loadErr).slice(0, 120) : '');
const pairedRender = (calls) => calls.every((c, i) => !/^setSize/.test(c) || calls.slice(i + 1).includes('render'));
if (page && page.ready) {
  page.frames(70); // entrance + a bit of idle spin
    const before = { writes: page.log.layoutWrites, draws: page.log.titleDraws, tex: page.log.texUpdates };
  // (1) iOS toolbar jitter
  const sizes = [], writes0 = page.log.layoutWrites;
  let setSizes = 0, setPR = 0, unpaired = 0;
  for (const h of [844, 770, 844, 790, 770, 844]) {
    page.win.innerHeight = h;
    if (dyn) { page.main.clientHeight = h; page.hero.clientHeight = HERO0.h + (h - MAIN0.h); }
    page.fireWindowResize(); page.fireResize(page.main); page.fireResize(page.hero);
    const calls = page.frame();
    setSizes += calls.filter((c) => /^setSize/.test(c)).length; setPR += calls.filter((c) => c === 'setPixelRatio').length;
    if (!pairedRender(calls)) unpaired++;
    sizes.push(h);
  }
  t(`iOS toolbar jitter ${sizes.join(' -> ')}: no layout-var rewrite (${page.log.layoutWrites - writes0} writes)`, page.log.layoutWrites === writes0);
  t(`iOS toolbar jitter: no setSize (${setSizes}) and no pixel-ratio change (${setPR}): the drawing buffer is never cleared`, setSizes === 0 && setPR === 0);
  t('iOS toolbar jitter: no frame has a setSize without a render after it', unpaired === 0);
  // (2) a real size change: notified many times in one frame, applied once, rendered in the same frame
  page.hero.clientHeight = HERO0.h + 24; page.main.clientHeight = MAIN0.h + (dyn ? 24 : 0);
  for (let i = 0; i < 5; i++) { page.fireResize(page.hero); page.fireResize(page.main); }
  page.fireWindowResize();
  const rc = page.frame();
  const sIdx = rc.findIndex((c) => /^setSize/.test(c));
  t('real size change (5 notifications in one frame): exactly ONE setSize', rc.filter((c) => /^setSize/.test(c)).length === 1, rc.join(','));
  t('real size change: a render is issued AFTER the setSize in the same frame (the cleared buffer is redrawn before it is shown)', sIdx >= 0 && rc.slice(sIdx + 1).includes('render'), rc.join(','));
  t('real size change: the camera aspect was refit to the new hero size in that frame', Math.abs(page.log.camera.aspect - HERO0.w / (HERO0.h + 24)) < 1e-9, String(page.log.camera.aspect));
  const rc2 = page.frame();
  t('the next frame has no second setSize (coalesced)', !rc2.some((c) => /^setSize/.test(c)));
  page.hero.clientHeight += 1; page.fireResize(page.hero);
  t('1 px hero jitter: no setSize', !page.frame().some((c) => /^setSize/.test(c)));
  // (3) the title texture is never redrawn by resizes
  t(`pad title texture never redrawn by a resize (fillText draws ${page.log.titleDraws} = ${before.draws}, texture updates ${page.log.texUpdates} = ${before.tex})`, page.log.titleDraws === before.draws && page.log.texUpdates === before.tex && before.draws === 2);
}

// ---------------- (2b) idle loop (reduced motion): a resize still ends in setSize + render ----------------
// (a second page needs a second process: this check re-runs itself once, see below)
if (REDUCED) {
  const p2 = await H.bootPage(root, { reduced: true, hero: HERO0, main: MAIN0 });
  p2.frames(80);
  const idle = p2.pending() === 0;
  p2.hero.clientHeight = HERO0.h + 30; p2.fireResize(p2.hero);
  const calls = p2.frame();
  const i = calls.findIndex((c) => /^setSize/.test(c));
  console.log(`${idle && i >= 0 && calls.slice(i + 1).includes('render') ? 'ok  ' : 'FAIL'} reduced motion (loop idle before: ${idle}): a resize still does setSize and then render in the same frame — ${calls.join(',')}`);
  process.exit(0);
}

// ---------------- (5) source / CSS ----------------
const htmlBody = [...css.matchAll(/(?<=^|\})()\s*([^{}]+)\{([^}]*)\}/g)].filter((m) => m[2].split(',').some((s) => /^\s*(html|body)\s*$/.test(s)));
t('html, body: overscroll-behavior: none', htmlBody.length > 0 && htmlBody.some((m) => /overscroll-behavior(-y)?\s*:\s*none/.test(m[3])));
t('no overflow:hidden / clip on html or body (content must really fit)', htmlBody.length > 0 && htmlBody.every((m) => !/overflow(-y)?\s*:\s*(hidden|clip)/.test(m[3])));
t('canvas touch-action: none (the page does not scroll; drag orbits)', /touch-action:\s*none/.test(rule(css, '#zp-hero canvas')));
t('main touch-action allows no vertical pan (pinch-zoom only)', /touch-action:\s*pinch-zoom\s*;/.test(mainRule) && !/pan-y/.test(css));
t('main height = 100svh (100vh fallback first), no dvh', /height:\s*100vh/.test(mainRule) && /height:\s*100svh/.test(mainRule) && !/dvh/.test(css) && mainRule.indexOf('100vh') < mainRule.indexOf('100svh'));
const land = stripJs(rd(ZP + '/zp-landing.js'));
t('zp-landing.js never keys layout off window.innerHeight / innerWidth', land.length > 0 && !/innerHeight|innerWidth/.test(land));
t('zp-landing.js: resize is applied in frame() only (needSize flag), no requestAnimationFrame inside a resize callback', /needSize = true/.test(land) && /if \(needSize\)/.test(land) && !/rq = requestAnimationFrame/.test(land));
t('one-screen content fits: fitLayout totalH <= h at 390x844, 375x667, 1440x900, 1280x800', typeof FIT.fitLayout === 'function' && [[390, 844], [375, 667], [1440, 900], [1280, 800]].every(([w, h]) => FIT.fitLayout({ w, h }).totalH <= h));

// ---------------- re-run the idle-loop scenario in a fresh process (one page per process) ----------------
if (H) {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), root], { encoding: 'utf8', env: { ...process.env, T640U_REDUCED: '1' }, timeout: 60000 });
  const line = (r.stdout || '').split('\n').filter((l) => /reduced motion/.test(l));
  const ok = line.length > 0 && line.every((l) => l.startsWith('ok'));
  t('reduced motion: loop idle, then a resize still does setSize + render in the same frame', ok, (line[0] || r.stderr || 'no output').replace(/^(ok  |FAIL) /, '').slice(0, 160));
}

console.log(fails ? `FAIL t640u-zp-no-blink (${fails})` : 'PASS t640u-zp-no-blink');
process.exit(fails ? 1 : 0);
