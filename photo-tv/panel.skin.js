// photo-tv/panel.skin.js: the photo panel's skin manifest (t640u step 7, F3/SF-3). Data only. photo-tv.js reads its canvas sizes
// through shared/skin.js canvasSize(manifest, key, tier); checks read the rest.
// The panel has no image-file textures (all code-drawn). signW x signH is the "Precious Memories" lettering + neon glow canvas
// (was photo-tv.js NEON_CW = 1024, NEON_CH = 192). Same size on every tier on purpose: a smaller phone canvas would change the sign.
export default {
  id: 'photo-panel',
  base: 'photo-tv/',
  textures: {},
  canvas: {
    signW: { desktop: 1024, phone: 1024 },
    signH: { desktop: 192, phone: 192 },
  },
  // no image files, so no phone bytes; texture memory is not capped by any check today (null = not checked)
  budget: { phoneTotalBytes: 0, phoneTexMB: null },
};
