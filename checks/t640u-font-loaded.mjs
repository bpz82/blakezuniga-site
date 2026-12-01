// | t640u-font-loaded | t640u / t664u / t667u | Sign font on iOS (H1, PLAN step 4, Decision 4) | `node checks/t640u-font-loaded.mjs [root]` (Node, ~7 s) |
// photo-tv.js ensureFont() must report the Zuniga Mission font as OK (and so let the sign be drawn with it) ONLY once a face
// with status === 'loaded' is in document.fonts, never because document.fonts.check() said true (iOS: check() can be true while
// the face is still 'unloaded', so the sign, drawn once, kept the fallback font for the whole visit).
// How: ensureFont is cut out of <root>/photo-tv/photo-tv.js as source text and RUN against stubbed document.fonts / FontFace
// (check() always true, the iOS lie). `import.meta.url` in the old body is replaced by the real file URL of photo-tv.js. loadFont /
// FONT_URL come from <root>/shared/assets.js if it exports them. The "draw" is simulated exactly like mountPhotoTV:
// fontOk = await ensureFont(); S.neon.font = fontOk ? NEON_FONT : 'fallback'; the sign is then drawn ONCE, and the canvas uses the
// real font only if a loaded Zuniga Mission face is in the set at that moment.
// Cases: A iOS lie + explicit face loads in 300 ms; B iOS lie, first explicit load errors, retry loads; C font never loads
// (must honestly report 'fallback', no throw); D desktop happy path (CSS face already loaded: OK at once, no extra FontFace,
// no extra wait); E fonts.check() is never called; F loadFont unit (never throws / rejects, null on failure, FONT_URL = old path).
// Fail-before (HEAD f3d6851 snapshot): checks/logs/t640u-font-loaded-before.log; pass-after: -after.log. Exits nonzero on fail.
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const ptvFile = path.join(root, 'photo-tv/photo-tv.js');
const ptvUrl = pathToFileURL(ptvFile).href;
const OLD_URL = new URL('../assets/fonts/ZunigaMission-Regular-v3.woff2', ptvUrl).href;   // the path photo-tv.js hardcoded before step 4
const NEON_FONT = 'Zuniga Mission', NEON_TEXT = 'Precious Memories';
console.log(`root ${root}`);

let fail = false;
const res = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };

const src = fs.readFileSync(ptvFile, 'utf8');
const i0 = src.indexOf('async function ensureFont()');
if (i0 < 0) { console.log('FAIL ensureFont() not found in photo-tv/photo-tv.js\nFAIL t640u-font-loaded'); process.exit(1); }
const i1 = src.indexOf('\n}\n', i0);
const body = src.slice(i0, i1 + 2).replace(/import\.meta\.url/g, '__META_URL');

let assets = {};
try { assets = await import(pathToFileURL(path.join(root, 'shared/assets.js')).href); } catch (e) { console.log(`note shared/assets.js not importable: ${e.message}`); }
const loadFont = assets.loadFont, FONT_URL = assets.FONT_URL;
console.log(`note shared/assets.js exports loadFont: ${typeof loadFont === 'function'}, FONT_URL: ${FONT_URL || '(none)'}`);

// ---- stubs ----
// face behaviour: plan[i] for the i-th explicit `new FontFace` ('ok' = loads after ms, 'err' = rejects after ms)
function makeEnv({ cssFace, cssLoadResolves, plan, ms = 300 }) {
  const env = { checkCalls: 0, constructed: [], set: new Set(), t0: Date.now(), listeners: {} };
  class FakeFace {
    constructor(family, source) {
      this.family = family; this.source = source; this.status = 'unloaded'; this.n = env.constructed.length;
      env.constructed.push(this);
    }
    load() {
      const how = plan[this.n] || 'err';
      this.status = 'loading';
      return new Promise((resolve, reject) => setTimeout(() => {
        if (how === 'ok') { this.status = 'loaded'; resolve(this); } else { this.status = 'error'; reject(new Error('NetworkError (stub)')); }
      }, ms));
    }
  }
  if (cssFace) env.set.add(cssFace);
  const fonts = {
    check() { env.checkCalls++; return true; },   // the iOS lie: true whatever the face status
    load() { return Promise.resolve(cssLoadResolves()); },
    add(f) { env.set.add(f); return fonts; },
    addEventListener(t, f) { (env.listeners[t] = env.listeners[t] || []).push(f); },
    removeEventListener(t, f) { env.listeners[t] = (env.listeners[t] || []).filter((x) => x !== f); },
  };
  env.fonts = fonts; env.FontFace = FakeFace;
  env.realFontDrawable = () => [...env.set].some((f) => String(f.family).replace(/["']/g, '') === NEON_FONT && f.status === 'loaded');
  return env;
}

async function runEnsure(env) {
  const g = globalThis, saved = { document: g.document, FontFace: g.FontFace };
  g.document = { fonts: env.fonts }; g.FontFace = env.FontFace;
  const quiet = { warn() { }, log() { }, error() { } };
  try {
    const ensureFont = new Function('document', 'FontFace', 'loadFont', 'FONT_URL', 'NEON_FONT', 'NEON_TEXT', '__META_URL', 'console',
      body + '\nreturn ensureFont;')(g.document, env.FontFace, loadFont, FONT_URL, NEON_FONT, NEON_TEXT, ptvUrl, quiet);
    let fontOk, threw = null;
    try { fontOk = await ensureFont(); } catch (e) { threw = e; }
    // mountPhotoTV: S.neon.font = fontOk ? NEON_FONT : 'fallback'; then signTextures(NEON_FONT) draws the sign ONCE, now.
    return { fontOk, threw, reported: fontOk ? NEON_FONT : 'fallback', drawnWithReal: env.realFontDrawable(), ms: Date.now() - env.t0 };
  } finally { g.document = saved.document; g.FontFace = saved.FontFace; }
}

// A: iOS. CSS face registered but still 'unloaded', fonts.load() resolves [] at once, check() true. Explicit face loads in 300 ms.
{
  const css = { family: '"Zuniga Mission"', status: 'unloaded' };
  const env = makeEnv({ cssFace: css, cssLoadResolves: () => [], plan: ['ok', 'ok'] });
  const r = await runEnsure(env);
  console.log(`A iOS lie, face loads in 300 ms: fontOk=${r.fontOk} reported=${r.reported} realFontAtDraw=${r.drawnWithReal} t=${r.ms} ms faces=${env.constructed.length}`);
  res(!r.threw, 'A ensureFont does not throw');
  res(r.fontOk === true && r.drawnWithReal, 'A sign drawn with the real font (a loaded face is in the set when ensureFont returns)');
  res(!(r.fontOk && !r.drawnWithReal), 'A never reports the font OK while it is not loaded (old check()/early-return path)');
  res(r.ms >= 280, `A waited for the face to load (${r.ms} ms >= 280)`);
  const srcOk = env.constructed.length > 0 && env.constructed[0].source === 'url(' + OLD_URL + ')';
  res(srcOk, `A explicit FontFace uses the same font URL as before (${env.constructed[0] ? env.constructed[0].source : 'no face built'})`);
}
// B: iOS, the first explicit load errors, the retry loads.
{
  const env = makeEnv({ cssFace: null, cssLoadResolves: () => [], plan: ['err', 'ok'] });
  const r = await runEnsure(env);
  console.log(`B iOS lie, first load errors, retry loads: fontOk=${r.fontOk} reported=${r.reported} realFontAtDraw=${r.drawnWithReal} t=${r.ms} ms faces=${env.constructed.length}`);
  res(!r.threw, 'B ensureFont does not throw');
  res(r.fontOk === r.drawnWithReal, 'B reported state matches what the sign is drawn with');
  res(r.fontOk === true && r.drawnWithReal, 'B retry brings the real font before the sign is drawn');
}
// C: the font never loads. Must honestly report 'fallback' (not NEON_FONT) and not throw.
{
  const env = makeEnv({ cssFace: { family: 'Zuniga Mission', status: 'error' }, cssLoadResolves: () => [], plan: ['err', 'err'] });
  const r = await runEnsure(env);
  console.log(`C font never loads: fontOk=${r.fontOk} reported=${r.reported} realFontAtDraw=${r.drawnWithReal} t=${r.ms} ms faces=${env.constructed.length}`);
  res(!r.threw, 'C ensureFont does not throw');
  res(r.fontOk === false && r.reported === 'fallback', 'C reports the fallback (S.neon.font = fallback) when no face loaded');
  res(r.ms < 15000, `C gives up in bounded time (${r.ms} ms < 15000)`);
}
// D: desktop happy path. The CSS face is already loaded and fonts.load() returns it: OK at once, no explicit FontFace, no wait.
{
  const css = { family: '"Zuniga Mission"', status: 'loaded' };
  const env = makeEnv({ cssFace: css, cssLoadResolves: () => [css], plan: [] });
  const r = await runEnsure(env);
  console.log(`D desktop, CSS face loaded: fontOk=${r.fontOk} reported=${r.reported} realFontAtDraw=${r.drawnWithReal} t=${r.ms} ms faces=${env.constructed.length}`);
  res(r.fontOk === true && r.drawnWithReal && r.reported === NEON_FONT, 'D reports Zuniga Mission and draws with it');
  res(env.constructed.length === 0, 'D builds no extra FontFace (no second font request on the happy path)');
  res(r.ms < 50, `D no added wait (${r.ms} ms < 50)`);
}
// E: fonts.check() is never used (any case).
{
  const env = makeEnv({ cssFace: null, cssLoadResolves: () => [], plan: ['ok'] });
  await runEnsure(env);
  res(env.checkCalls === 0, `E document.fonts.check() never called (calls: ${env.checkCalls})`);
}
// F: loadFont contract (unit).
if (typeof loadFont !== 'function') res(false, 'F shared/assets.js exports loadFont');
else {
  res(FONT_URL === new URL('../assets/fonts/ZunigaMission-Regular-v3.woff2', pathToFileURL(path.join(root, 'shared/assets.js')).href).href && FONT_URL === OLD_URL,
    `F FONT_URL is the one font path (${FONT_URL})`);
  const never = async (name, o) => {
    let v, threw = null;
    try { v = await loadFont(o); } catch (e) { threw = e; }
    res(!threw && v === null, `F ${name}: resolves null, no throw/reject (${threw ? 'threw ' + threw.message : String(v)})`);
  };
  const badCtor = function () { throw new Error('ctor boom'); };
  const throwingFonts = { load() { throw new Error('load boom'); }, check() { throw new Error('check must not be called'); }, add() { throw new Error('add boom'); } };
  await never('FontFace ctor throws, fonts.load throws', { family: NEON_FONT, url: FONT_URL, FontFace: badCtor, fonts: throwingFonts, retryMs: 5 });
  await never('no FontFace, no fonts', { family: NEON_FONT, url: FONT_URL, FontFace: null, fonts: null, retryMs: 5 });
  await never('no family', { url: FONT_URL, retryMs: 5 });
  class Unloaded { constructor() { this.status = 'unloaded'; } load() { return Promise.resolve(this); } }   // load() resolves but status stays unloaded
  await never('face.load() resolves but status stays unloaded', { family: NEON_FONT, url: FONT_URL, FontFace: Unloaded, fonts: { load: () => Promise.resolve([]), add() { } }, retryMs: 5 });
  class Ok { constructor(f) { this.family = f; this.status = 'unloaded'; } load() { this.status = 'loaded'; return Promise.resolve(this); } }
  const added = [];
  const v = await loadFont({ family: NEON_FONT, url: FONT_URL, FontFace: Ok, fonts: { load: () => Promise.resolve([]), add: (f) => added.push(f) }, retryMs: 5 });
  res(!!v && v.status === 'loaded' && added[0] === v, 'F success returns the loaded face and adds it to fonts');
}

console.log(fail ? 'FAIL t640u-font-loaded' : 'PASS t640u-font-loaded');
process.exit(fail ? 1 : 0);
