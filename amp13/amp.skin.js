// Amp texture manifest (data only). Files are relative to amp13/assets/. color = sRGB; repeat = RepeatWrapping.
// phone = file used on the phone tier (only rearStrip has one on this tree).
export const AMP_SKIN = {
  tolex: { file: 'tolex.jpg', color: true, repeat: true },
  normal: { file: 'tolex-normal.jpg', color: false, repeat: true },
  grille: { file: 'grille.jpg', color: true, repeat: true },
  leather: { file: 'leather.jpg', color: true, repeat: true },
  panel: { file: 'panel.jpg', color: true, repeat: false },
  // amp10 (Blake t196u) 10d: phones get a 1024x115 webp of the rear strip (was 2048x230, 1.8 MB level-0); desktop unchanged
  rearStrip: { file: 'rear-strip.jpg', phone: 'phone/rear-strip-1024.webp', color: true, repeat: false },
  rear: { file: 'rear.jpg', color: true, repeat: false },
  speaker: { file: 'speaker.jpg', color: true, repeat: false },
  chromeRough: { file: 'chrome-rough.jpg', color: false, repeat: true },
  badge: { file: 'badge-amp7.webp', color: true, repeat: false },
  zingaro: { file: 'zingaro-logo4-cutout-amp7.webp', color: true, repeat: false },
  knobCap: { file: 'knob-1-inlay-extended-amp7.webp', color: true, repeat: false },
  leg: { file: 'leg-amp8.webp', color: true, repeat: false },  // amp8 (Blake t174u/t178u): tilt-back leg photo, 124x1024 webp+alpha
  handle5: { file: 'handle-red5-amp9.webp', color: true, repeat: false }   // amp9 (Blake t188u): red handle #5 grain + stitching, 1024x256
};
