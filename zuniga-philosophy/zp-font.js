/*
 * Zuniga Philosophy landing (t621u, preview only). OWNS: the pad title font + printing it onto the paper texture. Explicit FontFace so
 * iOS Safari never prints the serif fallback (document.fonts.check() is TRUE for an unregistered family): face.load() ->
 * fonts.add -> draw only from a face whose status is 'loaded'. No DOM at import time (checks import it in Node with stubs).
 */
import { PAD_TITLE } from './zp-fit.js';
import { loadFont } from '../shared/assets.js';   // t640u step 12: the font attempt / retry is the shared loader

export const FONT_LOAD_TIMEOUT_MS = 8000;
export const FONT_RETRY_MS = 2000;

// Resolves to the loaded FontFace (already added to `fonts`) or null. Tries once, waits for 'loadingdone' / retryMs, tries once more.
// t640u step 12: the attempt / retry is shared/assets.js loadFont (generalized from this function); the same face is built:
// new FontFace(PAD_TITLE.familyName, 'url(<url>) format("woff2")', { weight: '400', style: 'normal' }), face.load() capped at
// timeoutMs (8 s), status 'loaded' required, then fonts.add; css: false = no CSS fonts.load step (this family has no @font-face).
export function loadPadFont({ FontFace, fonts, url, timeoutMs = FONT_LOAD_TIMEOUT_MS, retryMs = FONT_RETRY_MS }) {
  return loadFont({ family: PAD_TITLE.familyName, url, FontFace, fonts, css: false, format: 'woff2', descriptors: { weight: '400', style: 'normal' }, timeoutMs: { face: timeoutMs }, retryMs });
}

// Prints ZUNIGA over PHILOSOPHY on the paper (multiply ink). Returns false, drawing nothing, unless face is loaded and the canvas resolves the Mission family (width differs from serif).
export function drawPadTitle(g, cv, pxIn, face) {
  const T = PAD_TITLE;
  if (!face || face.status !== 'loaded') return false;
  g.save();
  g.font = '400 100px ' + T.family;
  const w1 = g.measureText(T.main).width;
  g.font = '400 100px serif';
  const w2 = g.measureText(T.main).width;
  if (!(w1 > 0) || w1 === w2) { g.restore(); return false; }
  g.font = '400 100px ' + T.family;
  const mainPx = (100 * cv.width * T.mainWidthFrac) / w1;
  const subPx = mainPx * T.subScale;
  g.font = '400 ' + mainPx.toFixed(2) + 'px ' + T.family;
  const capEm = (g.measureText('Z').actualBoundingBoxAscent || mainPx * 0.7) / mainPx;
  const mainBase = T.mainBaselineIn * pxIn;
  const subBase = mainBase + T.subGapEm * mainPx + capEm * subPx;
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = T.inkAlpha;
  g.fillStyle = T.ink;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(T.main, cv.width / 2, mainBase);
  g.font = '400 ' + subPx.toFixed(2) + 'px ' + T.family;
  g.fillText(T.sub, cv.width / 2, subBase);
  g.restore();
  return true;
}

// Draws once the font is in; retries 6 x 400 ms if the canvas does not resolve the family yet; onDrawn() after a draw.
export function printPadTitle(fontPromise, g, cv, pxIn, onDrawn, schedule = setTimeout) {
  return fontPromise.then((face) => {
    if (!face) return false;
    return new Promise((resolve) => {
      let n = 0;
      const tryDraw = () => {
        if (drawPadTitle(g, cv, pxIn, face)) { onDrawn(); resolve(true); } else if (++n < 6) schedule(tryDraw, 400); else resolve(false);
      };
      tryDraw();
    });
  });
}
