// shared/assets.js: loading site assets with retry (t640u step 1, F1 black-screen fix).
// Owns RETRY_DELAYS (moved from layout/doc.js:78, values unchanged; doc.js imports and re-exports it), loadTexture, status().
// No side effects on import; imports no page code; never throws into callers and never rejects. Exports are append-only.

// Delay before attempt i (attempt 0 is the first request, at once). Same timing as layout/doc.js load() (t623u).
// Frozen: doc.js and this module share the one array, so no importer can change the other's timing (both only read it).
export const RETRY_DELAYS = Object.freeze([0, 1000, 2000, 4000, 8000]);

// One row per loadTexture call; read by checks through status() (no window global). It grows per call for the life of the
// page load and is never trimmed: small by design (the guitar loads 9 files once per page load).
const log = [];

export function status() { return log.map((r) => ({ ...r })); }

// loadTexture(THREE, url, { retry, onLate, loader }) -> Promise<Texture|null>
// The first attempt is exactly today's TextureLoader request, with NO timeout (a texture that arrives after 35 s on a slow
// phone still shows). On an error event it resolves null (the caller applies its fallback at once) and keeps retrying in
// the background after retry[1], retry[2], ... ms; a retry that succeeds calls onLate(texture).
export function loadTexture(THREE, url, opts) {
  const o = opts || {}, delays = o.retry || RETRY_DELAYS, onLate = o.onLate;
  const row = { url, ok: false, tries: 0, ms: 0, late: false };
  log.push(row);
  const t0 = Date.now();
  let ldr = o.loader;
  return new Promise((resolve) => {
    let settled = false;
    const attempt = (i) => {
      row.tries++;
      const fail = () => {
        if (!settled) { settled = true; resolve(null); }
        if (i + 1 < delays.length) setTimeout(() => attempt(i + 1), delays[i + 1]);
        else row.ms = Date.now() - t0;
      };
      const ok = (tex) => {
        row.ok = true; row.ms = Date.now() - t0;
        if (!settled) { settled = true; resolve(tex); return; }
        row.late = true;
        if (typeof onLate === 'function') { try { onLate(tex); } catch (e) { try { console.warn('[assets] onLate failed:', url, e); } catch (_) { } } }
      };
      try {
        if (!ldr) ldr = new THREE.TextureLoader();
        ldr.load(url, ok, undefined, fail);
      } catch (_) { fail(); }
    };
    attempt(0);
  });
}

// ---- t640u step 4 (H1, Decision 4): the sign font ----
// The one JS path to the Zuniga Mission v3 font (was hardcoded in photo-tv.js:138). CSS @font-face / preload lines keep their own copies.
// FONT_URL is only a string here (nothing is fetched on import); photo-tv loads it lazily and only if the CSS face is not 'loaded'.
// It is built from FONT_PATH, not from a quoted URL literal, because this module is first-paint and must add no first-paint request
// reference (t479u-vv-seo counts URL-constructor literals here).
export const FONT_PATH = 'assets/fonts/ZunigaMission-Regular-v3.woff2';
const FONT_REL = '../' + FONT_PATH;
export const FONT_URL = new URL(FONT_REL, import.meta.url).href;

// loadFont({ family, url, FontFace, fonts, retryMs, text, timeoutMs }) -> Promise<FontFace|null>   (generalized from ZP loadPadFont)
// Contract: resolves a FontFace whose status === 'loaded' (and that is in `fonts`), or null. Never throws, never rejects.
// fonts.check() is NEVER used to decide success: on iOS it can be true while the face is still 'unloaded' (H1 bug).
//  1. fonts.load('64px "family"', text) (capped at timeoutMs.css, as before): a returned face with status 'loaded' (the CSS
//     @font-face face) is returned at once, so the desktop happy path is today's request with no extra fetch or wait.
//  2. else an explicit new FontFace(family, url(url)): face.load() capped at timeoutMs.face, status must be 'loaded', then fonts.add.
//  3. if step 2 fails: one more try of step 2 after `loadingdone` or retryMs (ZP spirit). Then null.
// Optional (t640u step 12, for ZP zp-font.js loadPadFont; defaults = the behaviour above, so photo-tv.js is unchanged):
//   css: false  skip step 1 (ZP's pad family has no CSS @font-face: it always uses the explicit face)
//   format      appended to the face src as ' format("<format>")' (ZP: 'woff2')
//   descriptors third FontFace argument (ZP: { weight: '400', style: 'normal' })
export function loadFont(opts) {
  const o = opts || {}, family = o.family, url = o.url || FONT_URL, text = o.text;
  const g = typeof globalThis !== 'undefined' ? globalThis : {};
  const FF = o.FontFace || g.FontFace;
  let fonts = o.fonts;
  if (!fonts) { try { fonts = g.document && g.document.fonts; } catch (_) { fonts = null; } }
  const tm = o.timeoutMs || {}, cssMs = tm.css != null ? tm.css : 3000, faceMs = tm.face != null ? tm.face : 4000;
  const retryMs = o.retryMs != null ? o.retryMs : 2000;
  const src = 'url(' + url + ')' + (o.format ? ' format("' + o.format + '")' : '');   // t640u step 12: optional format
  const isLoaded = (f) => { try { return !!f && f.status === 'loaded'; } catch (_) { return false; } };
  const lim = (p, ms) => { let t = 0; return Promise.race([Promise.resolve(p), new Promise((r) => { t = setTimeout(r, ms); })]).finally(() => clearTimeout(t)); };
  const viaCss = async () => {
    if (!fonts || typeof fonts.load !== 'function') return null;
    try {
      const list = await lim(fonts.load('64px "' + family + '"', text), cssMs);
      if (list && typeof list.find === 'function') return list.find(isLoaded) || null;
    } catch (_) { }
    return null;
  };
  const viaFace = async () => {
    if (typeof FF !== 'function') return null;
    try {
      const face = o.descriptors ? new FF(family, src, o.descriptors) : new FF(family, src);   // t640u step 12: optional descriptors
      await lim(face.load(), faceMs);
      if (!isLoaded(face)) return null;
      if (fonts && typeof fonts.add === 'function') fonts.add(face);
      return face;
    } catch (_) { return null; }
  };
  const retry = () => new Promise((resolve) => {
    let done = false, t = 0;
    const go = () => {
      if (done) return; done = true; clearTimeout(t);
      try { fonts && fonts.removeEventListener && fonts.removeEventListener('loadingdone', go); } catch (_) { }
      viaFace().then(resolve, () => resolve(null));
    };
    try { fonts && fonts.addEventListener && fonts.addEventListener('loadingdone', go); } catch (_) { }
    t = setTimeout(go, retryMs);
  });
  return (async () => {
    try {
      if (!family) return null;
      return (o.css === false ? null : await viaCss()) || (await viaFace()) || (await retry());   // t640u step 12: css: false skips step 1
    } catch (_) { return null; }
  })();
}
