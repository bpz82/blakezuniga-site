// amp13/amp.skin.js: the amp's skin manifest (t965u B2, as ZP t640u step 7 / F3). Data only: read by shared/skin.js loadSkin (amp.js
// loadTextures and prefetchAmpTextures, one path). Was amp.js `const specs` ([file, color, repeat] with one AMP10_PHONE ternary).
// base is the default; amp.js passes its runtime asset base (opts.assetBase).
// No fallback colours: a failed amp texture stays null, as before (the amp builds without that map).
// Phone history: amp10 10d (Blake t196u) rear strip 2048x230 -> 1024x115. This line has no other phone files.
export default {
  id: 'amp',
  base: 'amp13/assets/',
  textures: {
    tolex: { desktop: 'tolex.jpg', color: true, repeat: true },
    normal: { desktop: 'tolex-normal.jpg', color: false, repeat: true },
    grille: { desktop: 'grille.jpg', color: true, repeat: true },
    leather: { desktop: 'leather.jpg', color: true, repeat: true },
    panel: { desktop: 'panel.jpg', color: true, repeat: false },
    rearStrip: { desktop: 'rear-strip.jpg', phone: 'phone/rear-strip-1024.webp', color: true, repeat: false },
    rear: { desktop: 'rear.jpg', color: true, repeat: false },
    speaker: { desktop: 'speaker.jpg', color: true, repeat: false },
    chromeRough: { desktop: 'chrome-rough.jpg', color: false, repeat: true },
    badge: { desktop: 'badge-amp7.webp', color: true, repeat: false },
    zingaro: { desktop: 'zingaro-logo4-cutout-amp7.webp', color: true, repeat: false },
    knobCap: { desktop: 'knob-1-inlay-extended-amp7.webp', color: true, repeat: false },
    leg: { desktop: 'leg-amp8.webp', color: true, repeat: false },   // amp8 (Blake t174u/t178u): tilt-back leg photo, 124x1024 webp+alpha
    handle5: { desktop: 'handle-red5-amp9.webp', color: true, repeat: false },   // amp9 (Blake t188u): red handle #5
  },
  canvas: {},
  budget: {},
};
