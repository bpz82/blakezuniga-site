// shared/skin.js: model skins (t640u step 7; F3 skins, F12 canvas textures, H13 text fit). Owns resolveSkin, loadSkin,
// makeCanvasTexture, canvasSize, fitText. A skin is a data-only manifest kept next to its model (<model>.skin.js):
//   export default { id, base, textures: { key: { desktop, phone, color, repeat, fallback } }, canvas: { key: { desktop, phone } },
//                    budget: { phoneTotalBytes, phoneTexMB } }   // budget is read by checks (t640u-skin-manifests), not at runtime
// Slimming a texture for phones = editing one manifest entry. Imports only ./assets.js (texture loading with retry).
// No side effects on import; never throws into callers on the load path; loadSkin never rejects. Exports are append-only.
// Contains no URL literal / fetch / import() (this module is first-paint: t479u-vv-seo counts those).
import { loadTexture } from './assets.js';

// tier: the PHONE_TIER boolean from shared/device.js (true = phone), or the strings 'phone' / 'desktop' (checks).
const isPhone = (tier) => tier === true || tier === 'phone';

// resolveSkin(manifest, tier) -> { [key]: { url, srgb, repeat, fallback } }. Pure (Node-testable). url = base + the tier's file
// (the phone file when the tier is phone and the entry has one, else desktop). Key order = manifest order.
export function resolveSkin(manifest, tier) {
  const out = {}, tx = (manifest && manifest.textures) || {}, base = (manifest && manifest.base) || '';
  for (const key of Object.keys(tx)) {
    const e = tx[key];
    const file = isPhone(tier) && e.phone ? e.phone : e.desktop;
    out[key] = { url: base + file, srgb: !!e.color, repeat: !!e.repeat, fallback: e.fallback == null ? null : e.fallback };
  }
  return out;
}

// canvasSize(manifest, key, tier) -> number: the only way an owner reads a canvas size from its manifest.
export function canvasSize(manifest, key, tier) {
  const c = manifest.canvas[key];
  return isPhone(tier) && c.phone != null ? c.phone : c.desktop;
}

// loadSkin(THREE, manifest, { tier, aniso, own, onEach }) -> Promise<{ [key]: Texture|null }>. Never rejects.
// Every key loads at once through shared/assets.js loadTexture (one TextureLoader per call; first attempt = a plain
// TextureLoader request, no timeout; a failed key resolves null and keeps retrying in the background). Each texture that
// arrives gets: own(t) (if given), colorSpace sRGB / none from `color`, Repeat / ClampToEdge wrapping from `repeat`, and
// anisotropy = aniso (if a number). onEach(key, texture|null, { late, entry }) runs once per key when it settles
// (late: false) and again if a background retry later succeeds (late: true, texture never null); an onEach that throws is
// logged, never propagated. A retry that lands after the promise resolved is NOT in the returned map: use onEach late.
export function loadSkin(THREE, manifest, opts) {
  const o = opts || {};
  return new Promise((resolve) => {
    let table, loader;
    try { table = resolveSkin(manifest, o.tier); loader = new THREE.TextureLoader(); }
    catch (e) { try { console.warn('[skin] bad manifest:', manifest && manifest.id, e); } catch (_) { } resolve({}); return; }
    const style = (t, e) => {
      if (typeof o.own === 'function') o.own(t);
      t.colorSpace = e.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = e.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      if (typeof o.aniso === 'number') t.anisotropy = o.aniso;
      return t;
    };
    const each = (key, t, late, entry) => {
      if (typeof o.onEach !== 'function') return;
      try { o.onEach(key, t, { late, entry }); } catch (e) { try { console.warn('[skin] onEach failed:', key, e); } catch (_) { } }
    };
    const keys = Object.keys(table);
    Promise.all(keys.map((key) => {
      const e = table[key];
      return loadTexture(THREE, e.url, {
        loader,
        onLate: (t) => { style(t, e); each(key, t, true, e); },
      }).then((t) => { if (t) style(t, e); each(key, t || null, false, e); return t || null; }, () => null);
    })).then((list) => {
      const out = {};
      keys.forEach((k, i) => { out[k] = list[i]; });
      resolve(out);
    }, () => resolve({}));
  });
}

// makeCanvasTexture(THREE, w, h, draw, { srgb, repeat, aniso }) -> CanvasTexture   (F12: one helper for code-drawn textures)
// draw(ctx2d, w, h) paints a fresh w x h canvas. Defaults srgb true, repeat true (photo-tv canvasTex's defaults); anisotropy
// is set only when given (three's default is 1).
export function makeCanvasTexture(THREE, w, h, draw, opts) {
  const o = opts || {}, srgb = o.srgb !== false, repeat = o.repeat !== false;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (typeof o.aniso === 'number') t.anisotropy = o.aniso;
  return t;
}

// fitText(g, text, family, maxW, maxPx) -> px   (H13: the two identical photo-tv sign copies)
// Measures `text` at FIT_MEASURE_PX in `family` (leaves g.font set to that measure font, as the old inline code did), then
// scales linearly so the text is maxW wide, floored, capped at maxPx. A zero width measures as 1. The caller sets the final font.
// Not this maths: ZP's apps/zuniga-philosophy zp-font.js fit (a different named rule) stays in its own file, untouched.
export const FIT_MEASURE_PX = 120;
export function fitText(g, text, family, maxW, maxPx) {
  const px = FIT_MEASURE_PX; g.font = px + 'px ' + family;
  const tw = g.measureText(text).width || 1;
  return Math.min(maxPx, Math.floor(px * maxW / tw));
}
