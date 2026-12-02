// t621u-pad-title-font (Blake ask t621u, pt621u Nov 30 2026 5:42 PM ET: on iPhone Safari the ZUNIGA / PHILOSOPHY printed on the
// pad rendered in a Times-like serif, not Zuniga Mission.) Preview branch only.
// Cause: zp-landing.js waited on document.fonts.load('400 100px Zuniga Mission') then document.fonts.check(). On WebKit, when
// the CSS @font-face is not parsed/registered yet, load() resolves [] and check() is TRUE for an unknown family (spec), so the
// title was drawn in the fallback serif and never redrawn.
// Protects: zp-landing.js builds the face itself: new FontFace(<own canvas family>, url(new URL('../assets/fonts/
//   ZunigaMission-Regular-v3.woff2', import.meta.url)) format("woff2")), awaits face.load(), document.fonts.add(face); the pad
//   title is drawn ONLY from a face with status 'loaded' (not on document.fonts.check), under that registered Mission family
//   (never a generic / serif / Times family), then paperTex.needsUpdate + re-render; load failure / > 8 s -> one retry on
//   'loadingdone' / 2 s, then NO title (never another font); index.html keeps the crossorigin woff2 preload and the CSS keeps
//   the 'Zuniga Mission' @font-face for the CSS fallback pad. Node simulation with stub FontFace / fonts / canvas: a FontFace
//   that never resolves -> nothing is drawn; one that resolves -> drawn once, family = the Mission family, onDrawn (needsUpdate)
//   once; a face that is not 'loaded', or a canvas that still resolves the family to serif -> nothing drawn.
// Optional root: argv[2] or $CHECK_ROOT, else the repo root (parent of checks/).
// Runs: Node (no browser). Runtime ~1 s. Exits nonzero on fail.
// Evidence: before (HEAD 74550db files in checks/logs/t621u-before-root): checks/logs/t621u-pad-title-font-before.log -> FAIL
//           after  (preview-zp-landing worktree):                          checks/logs/t621u-pad-title-font-after.log  -> PASS
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const checksDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(checksDir, '..'));
const ZP = 'zuniga-philosophy';
let fails = 0;
const t = (name, ok, extra = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
};
const rd = (rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return ''; } };
const stripJs = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
const land = stripJs(rd(ZP + '/zp-landing.js'));
const fontJs = stripJs(rd(ZP + '/zp-font.js'));
const page = rd(ZP + '/index.html');
const css = rd(ZP + '/zp-landing.css');
const allJs = fs.existsSync(path.join(root, ZP)) ? fs.readdirSync(path.join(root, ZP)).filter((f) => /\.js$/.test(f)).map((f) => stripJs(rd(ZP + '/' + f))).join('\n') : '';
const WOFF = 'ZunigaMission-Regular-v3.woff2';

// ---------------- 1. source ----------------
t('zp-landing.js resolves the shared woff2 with new URL(\'../assets/fonts/' + WOFF + '\', import.meta.url)',
  /new URL\(\s*'\.\.\/assets\/fonts\/ZunigaMission-Regular-v3\.woff2'\s*,\s*import\.meta\.url\s*\)/.test(land));
t('zp-landing.js starts loadPadFont({ FontFace, fonts: document.fonts, url }) at module start (before start3D)',
  /loadPadFont\(\s*\{[^}]*FontFace[^}]*document\.fonts[^}]*url:/.test(land) && land.indexOf('loadPadFont(') > 0 && land.indexOf('loadPadFont(') < land.indexOf('async function start3D'));
// t640u step 12 MEASUREMENT CHANGE (tight): zp-font.js loadPadFont is now a thin caller of shared/assets.js loadFont (the same
// attempt / retry, generalized from it), so the three text pins below read the SAME facts from the two files: zp-font.js must pass
// exactly family PAD_TITLE.familyName, css: false, format 'woff2', descriptors { weight '400', style 'normal' }, timeoutMs { face:
// FONT_LOAD_TIMEOUT_MS = 8000 }, retryMs FONT_RETRY_MS = 2000, and shared/assets.js must build the face from them, cap face.load(),
// require status 'loaded' before fonts.add, and retry once on 'loadingdone' / retryMs then null. The behaviour rows (section 2) unchanged.
const assetsJs = stripJs(rd('shared/assets.js'));
const lf = (() => { const a = assetsJs.indexOf('export function loadFont('); return a < 0 ? '' : assetsJs.slice(a); })();
const padCall = /export function loadPadFont\(\{ FontFace, fonts, url, timeoutMs = FONT_LOAD_TIMEOUT_MS, retryMs = FONT_RETRY_MS \}\) \{\s*return loadFont\(\{ family: PAD_TITLE\.familyName, url, FontFace, fonts, css: false, format: 'woff2', descriptors: \{ weight: '400', style: 'normal' \}, timeoutMs: \{ face: timeoutMs \}, retryMs \}\);\s*\}/.test(fontJs)
  && /import \{ loadFont \} from '\.\.\/shared\/assets\.js'/.test(fontJs);
t('zp-font.js builds new FontFace(<family>, \'url(...) format("woff2")\', { weight: \'400\', style: \'normal\' }) (t640u MC: via shared/assets.js loadFont format + descriptors)',
  padCall && /const src = 'url\(' \+ url \+ '\)' \+ \(o\.format \? ' format\("' \+ o\.format \+ '"\)' : ''\);/.test(lf) && /const face = o\.descriptors \? new FF\(family, src, o\.descriptors\) : new FF\(family, src\);/.test(lf));
t('zp-font.js awaits face.load() (raced with the 8 s timeout), checks face.status === \'loaded\', then fonts.add(face) (t640u MC: loadFont viaFace, faceMs = timeoutMs.face)',
  padCall && /FONT_LOAD_TIMEOUT_MS\s*=\s*8000/.test(fontJs) && /faceMs = tm\.face != null \? tm\.face : 4000/.test(lf) && /await lim\(face\.load\(\), faceMs\);/.test(lf)
  && /if \(!isLoaded\(face\)\) return null;/.test(lf) && lf.indexOf('if (!isLoaded(face)) return null;') < lf.indexOf('fonts.add(face)') && lf.indexOf('await lim(face.load(), faceMs);') < lf.indexOf('if (!isLoaded(face)) return null;')
  && /return \(o\.css === false \? null : await viaCss\(\)\) \|\| \(await viaFace\(\)\) \|\| \(await retry\(\)\);/.test(lf));
t('one retry: on \'loadingdone\' or after FONT_RETRY_MS (2 s), then null (t640u MC: loadFont retry)', padCall && /FONT_RETRY_MS\s*=\s*2000/.test(fontJs) && /addEventListener\('loadingdone', go\)/.test(lf) && /t = setTimeout\(go, retryMs\)/.test(lf) && /viaFace\(\)\.then\(resolve, \(\) => resolve\(null\)\)/.test(lf));
const dpt = (() => { const a = fontJs.indexOf('function drawPadTitle('); if (a < 0) return ''; let i = fontJs.indexOf('{', a), d = 0; for (; i < fontJs.length; i++) { if (fontJs[i] === '{') d++; else if (fontJs[i] === '}' && --d === 0) break; } return fontJs.slice(a, i + 1); })();
t('drawPadTitle returns false unless face.status === \'loaded\' (before any fillText)', /if \(!face \|\| face\.status !== 'loaded'\) return false/.test(dpt) && dpt.indexOf("face.status !== 'loaded'") < dpt.indexOf('fillText'));
t('drawPadTitle is NOT gated on document.fonts.check (nowhere in the page JS)', dpt.length > 0 && !/fonts\.check\(/.test(allJs) && !/document\.fonts\.load\(/.test(allJs));
t('drawPadTitle draws with PAD_TITLE.family only, and refuses when the canvas width equals plain serif (family not resolved)',
  /T\.family/.test(dpt) && (dpt.match(/g\.font = /g) || []).length >= 4 && /'400 100px serif'/.test(dpt) && /w1 === w2\) \{ g\.restore\(\); return false; \}/.test(dpt) && dpt.indexOf('w1 === w2') < dpt.indexOf('fillText'));
t('no generic / serif / Times family is ever used to draw the title (PAD_TITLE.family is one quoted Mission family, no fallback list)',
  (() => { const f = stripJs(rd(ZP + '/zp-fit.js')); const m = /family:\s*"('[^']+')"/.exec(f); return !!m && m[1] === "'ZP Mission Pad'" && !/serif|sans|Times|Georgia|system-ui/i.test(m[1]); })()
  && (dpt.match(/fillText/g) || []).length === 2 && !/fillText[^;]*serif/.test(dpt));
t('zp-landing.js has no direct draw path: the only way to the canvas title is printPadTitle(padFont, ...) (no drawPadTitle / fillText in landing)', /printPadTitle\(\s*padFont\s*,/.test(land) && !/drawPadTitle|fillText\(|\.getContext\('2d'\)\.font|g\.font/.test(land) && /import \{[^}]*PAD_TITLE[^}]*\} from '\.\/zp-fit\.js'/.test(land));
t('onDrawn sets pad.paperTex.needsUpdate = true and re-renders', /printPadTitle\([^)]*\(\)\s*=>\s*\{\s*pad\.paperTex\.needsUpdate = true;[^}]*stage\.render\(\)/.test(land));
t('title not drawn when the font fails: printPadTitle resolves false on a null face (no fallback draw) and the page warns', /if \(!face\) return false/.test(fontJs) && /title font unavailable/.test(land));
t('index.html keeps the crossorigin woff2 preload (the FontFace fetch hits it)', new RegExp('<link rel="preload" href="\\.\\./assets/fonts/' + WOFF.replace(/\./g, '\\.') + '" as="font" type="font/woff2" crossorigin>').test(page));
t("CSS keeps the 'Zuniga Mission' @font-face (CSS fallback pad + heading + button)", /@font-face\s*\{[^}]*font-family:\s*'Zuniga Mission'[^}]*ZunigaMission-Regular-v3\.woff2/.test(css));

// ---------------- 2. Node simulation with stubs ----------------
let M = null;
try { M = await import(pathToFileURL(path.join(root, ZP, 'zp-font.js')).href); } catch (e) { console.log('     zp-font.js not importable: ' + String(e.message).slice(0, 100)); }
t('zp-font.js imports in Node and exports loadPadFont / drawPadTitle / printPadTitle', !!M && ['loadPadFont', 'drawPadTitle', 'printPadTitle'].every((k) => typeof M[k] === 'function'));
if (M && M.loadPadFont) {
  const URL_ = 'https://x.test/assets/fonts/' + WOFF;
  const mkFonts = () => { const f = { added: [], listeners: {}, add(x) { f.added.push(x); }, addEventListener(n, cb) { f.listeners[n] = cb; }, removeEventListener() {} }; return f; };
  const mkFace = (mode) => class FF {
    constructor(fam, src, desc) { this.family = fam; this.src = src; this.desc = desc; this.status = 'unloaded'; FF.made.push(this); }
    load() {
      if (mode === 'never') return new Promise(() => {});
      if (mode === 'error') { this.status = 'error'; return Promise.resolve(this); }
      this.status = 'loaded'; return Promise.resolve(this);
    }
  };
  const mkCanvas = (resolves = true) => {
    const log = { fills: [], measured: [], saves: 0, restores: 0 };
    const g = {
      font: '', globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '', textAlign: '', textBaseline: '',
      save() { log.saves++; }, restore() { log.restores++; },
      measureText(s) { log.measured.push(this.font); const px = parseFloat(/(\d+(?:\.\d+)?)px/.exec(this.font)[1]); const mission = resolves && /ZP Mission Pad/.test(this.font); return { width: s.length * px * (mission ? 0.56 : 0.5), actualBoundingBoxAscent: px * 0.7 }; },
      fillText(s, x, y) { log.fills.push({ s, x, y, font: this.font }); },
    };
    return { g, cv: { width: 1024 }, log };
  };

  // a) FontFace that never resolves -> nothing is drawn (timeout 30 ms, retry 30 ms)
  {
    const FF = mkFace('never'); FF.made = []; const fonts = mkFonts(); const c = mkCanvas();
    let drawn = 0, face = 'unset';
    const p = M.loadPadFont({ FontFace: FF, fonts, url: URL_, timeoutMs: 30, retryMs: 30 });
    p.then((f) => { face = f; });
    const res = await M.printPadTitle(p, c.g, c.cv, 120, () => { drawn++; }, (fn, ms) => setTimeout(fn, 1));
    t('FontFace that never resolves: load times out, retried once, resolves null, the title is NEVER drawn (0 fillText, onDrawn 0)', face === null && res === false && c.log.fills.length === 0 && drawn === 0 && FF.made.length === 2 && fonts.added.length === 0,
      `faces made ${FF.made.length}, fillText ${c.log.fills.length}`);
  }
  // b) resolves -> drawn once with the Mission family
  {
    const FF = mkFace('ok'); FF.made = []; const fonts = mkFonts(); const c = mkCanvas();
    let drawn = 0;
    const p = M.loadPadFont({ FontFace: FF, fonts, url: URL_ });
    const res = await M.printPadTitle(p, c.g, c.cv, 120, () => { drawn++; });
    const f0 = FF.made[0];
    t('FontFace that resolves: constructed once with the shared woff2 url + family \'ZP Mission Pad\' (400 / normal), added to document.fonts once',
      FF.made.length === 1 && f0.family === 'ZP Mission Pad' && f0.src === 'url(' + URL_ + ') format("woff2")' && f0.desc.weight === '400' && f0.desc.style === 'normal' && fonts.added.length === 1 && fonts.added[0] === f0, f0 && f0.src);
    t('... then the title is drawn exactly once (ZUNIGA then PHILOSOPHY, centred), every fillText font uses \'ZP Mission Pad\' and none is serif / Times, onDrawn (paperTex.needsUpdate) once',
      res === true && drawn === 1 && c.log.fills.length === 2 && c.log.fills[0].s === 'ZUNIGA' && c.log.fills[1].s === 'PHILOSOPHY'
      && c.log.fills.every((f) => /'ZP Mission Pad'/.test(f.font) && !/serif|Times/i.test(f.font)) && c.log.saves === c.log.restores,
      c.log.fills.map((f) => f.font).join(' | '));
    // draw helper: gated on the loaded face
    const c2 = mkCanvas();
    t('drawPadTitle(null face) and a face whose status is not \'loaded\' draw nothing', M.drawPadTitle(c2.g, c2.cv, 120, null) === false && M.drawPadTitle(c2.g, c2.cv, 120, { status: 'loading' }) === false && c2.log.fills.length === 0);
  }
  // c) load() resolves but status is 'error' -> never drawn
  {
    const FF = mkFace('error'); FF.made = []; const fonts = mkFonts(); const c = mkCanvas();
    let drawn = 0;
    const p = M.loadPadFont({ FontFace: FF, fonts, url: URL_, timeoutMs: 30, retryMs: 20 });
    const res = await M.printPadTitle(p, c.g, c.cv, 120, () => { drawn++; }, (fn) => setTimeout(fn, 1));
    t('FontFace that ends in status \'error\': not added, title never drawn', res === false && drawn === 0 && c.log.fills.length === 0 && fonts.added.length === 0);
  }
  // d) loaded face but the canvas does not resolve the family (width == serif) -> nothing drawn, retried, still nothing
  {
    const FF = mkFace('ok'); FF.made = []; const fonts = mkFonts(); const c = mkCanvas(false);
    let drawn = 0;
    const p = M.loadPadFont({ FontFace: FF, fonts, url: URL_ });
    const res = await M.printPadTitle(p, c.g, c.cv, 120, () => { drawn++; }, (fn) => setTimeout(fn, 1));
    t('canvas still resolves the family to serif (width equal): retried, never drawn in the stand-in font', res === false && drawn === 0 && c.log.fills.length === 0);
  }
  // e) first attempt fails, 'loadingdone' triggers the one retry which succeeds
  {
    let n = 0;
    const FF = class { constructor() { this.status = 'unloaded'; n++; } load() { if (n === 1) { this.status = 'error'; return Promise.reject(new Error('net')); } this.status = 'loaded'; return Promise.resolve(this); } };
    const fonts = mkFonts();
    const p = M.loadPadFont({ FontFace: FF, fonts, url: URL_, timeoutMs: 1000, retryMs: 5000 });
    setTimeout(() => fonts.listeners.loadingdone && fonts.listeners.loadingdone(), 20);
    const face = await p;
    t('first load fails -> one retry on document.fonts \'loadingdone\' (not waiting the 2 s) -> loaded face added', n === 2 && !!face && face.status === 'loaded' && fonts.added.length === 1);
  }
}

console.log(fails ? `FAIL t621u-pad-title-font (${fails})` : 'PASS t621u-pad-title-font');
process.exit(fails ? 1 : 0);
