// amp13/amp.skin.js: the amp's skin manifest (t640u step 7, F3). Data only: read by shared/skin.js loadSkin (amp.js loadTextures
// and prefetchAmpTextures, one path) and by checks (t640u-skin-manifests, t636u-phone-amp-textures). Was amp.js `const specs`
// ([file, color, repeat] with AMP10_PHONE ternaries). base is the default; amp.js passes its runtime asset base (opts.assetBase).
// No fallback colours: a failed amp texture stays null, as before (the amp builds without that map).
// Phone history: amp10 10d (Blake t196u) rear strip 2048x230 -> 1024x115; t636u (Blake) downscaled WebPs, same aspect/UVs.
export default {
  id: 'amp',
  base: 'amp13/assets/',
  textures: {
    tolex: { desktop: 'tolex.jpg', color: true, repeat: true },
    normal: { desktop: 'tolex-normal.jpg', color: false, repeat: true },
    grille: { desktop: 'grille.jpg', phone: 'phone/grille-512.webp', color: true, repeat: true },
    leather: { desktop: 'leather.jpg', color: true, repeat: true },
    panel: { desktop: 'panel.jpg', phone: 'phone/panel-1536.webp', color: true, repeat: false },
    rearStrip: { desktop: 'rear-strip.jpg', phone: 'phone/rear-strip-1024.webp', color: true, repeat: false },
    rear: { desktop: 'rear.jpg', phone: 'phone/rear-768.webp', color: true, repeat: false },
    speaker: { desktop: 'speaker.jpg', phone: 'phone/speaker-512.webp', color: true, repeat: false },
    chromeRough: { desktop: 'chrome-rough.jpg', color: false, repeat: true },
    badge: { desktop: 'badge-amp7.webp', phone: 'phone/badge-768.webp', color: true, repeat: false },
    zingaro: { desktop: 'zingaro-logo4-cutout-amp7.webp', phone: 'phone/zingaro-768.webp', color: true, repeat: false },
    knobCap: { desktop: 'knob-1-inlay-extended-amp7.webp', color: true, repeat: false },
    leg: { desktop: 'leg-amp8.webp', color: true, repeat: false },   // amp8 (Blake t174u/t178u): tilt-back leg photo, 124x1024 webp+alpha
    handle5: { desktop: 'handle-red5-amp9.webp', phone: 'phone/handle-768.webp', color: true, repeat: false },   // amp9 (Blake t188u): red handle #5
  },
  canvas: {},
  // t636u pins: the 7 slimmed keys (rear, panel, badge, zingaro, handle5, grille, speaker) total <= 400000 bytes on phones;
  // estimated phone texture memory of all keys <= 16 MB.
  budget: { phoneTotalBytes: 400000, phoneTexMB: 16 },
};
