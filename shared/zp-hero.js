/*
 * shared/zp-hero.js (t718u, Blake: the animated gold title GIF is the email hero). ONE owner of the hero's geometry and paths.
 * Pure (no DOM, no three, no node: the email renderer, the sender, the scene and the capture tool all import it).
 *   width / height: the GIF and the hero <img> in CSS px (600 x 338, 16:9-ish). The scene renders at this size, the capture
 *     writes this size, the renderer sets width / height attributes from it. Nobody else types 600 or 338.
 *   path:   the GIF, relative to the site root (served on the preview origin; the email uses linkOrigin + '/' + path).
 *   poster: the first frame as a PNG (the welcome page fallback when WebGL or the scene is off).
 * Re-capture: node tools/capture-gold-gif.mjs (see its header).
 */
export const ZP_HERO = Object.freeze({
  width: 600,
  height: 338,
  path: 'assets/email/zp-gold-title.gif',
  poster: 'assets/email/zp-gold-title-poster.png',
});
