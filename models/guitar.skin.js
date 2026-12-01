// models/guitar.skin.js: the guitar's skin manifest (t640u step 7, F3). Data only: read by shared/skin.js loadSkin (index.html)
// and by checks (t640u-skin-manifests, t633u-phone-top-texture). Was index.html `const files` (phone ternaries) + `FALLBACK`.
// Every texture is sRGB colour with repeat wrapping (index.html texSet). `fallback`: the 1x1 colour a key gets if its file fails
// (t640u step 1, F1, Decision 3: the desktop image's average colour), until a background retry lands.
// Phone history: amp10 10d (Blake t196u) headstock face 820x2000 -> 512x1250, body wood 1024x1268 -> 768x951 (same aspect);
// t633u (Blake) top photo 1536 WebP q90 (1024 was rejected in app8 for softness near the knobs, so 1536 is the floor).
export default {
  id: 'guitar',
  base: 'assets/',
  textures: {
    top: { desktop: 'top-2048-v2.jpg', phone: 'phone/top-1536-q90.webp', color: true, repeat: true, fallback: 0x2b060a },
    wood: { desktop: 'wood-1024.jpg', phone: 'phone/wood-768.webp', color: true, repeat: true, fallback: 0x2c0409 },
    maple: { desktop: 'maple.jpg', color: true, repeat: true, fallback: 0xb47b55 },
    headFace: { desktop: 'headstock-face-sym.jpg', phone: 'phone/headstock-face-sym.webp', color: true, repeat: true, fallback: 0x3d2e24 },
    knobVol: { desktop: 'knob-volume.jpg', color: true, repeat: true, fallback: 0xddd3bb },
    knobTone: { desktop: 'knob-tone.jpg', color: true, repeat: true, fallback: 0xe1d6bd },
    knobSkirt: { desktop: 'knob-skirt.jpg', color: true, repeat: true, fallback: 0xe3d7b9 },
    label1225: { desktop: 'label-1225.jpg', color: true, repeat: true, fallback: 0xeb3e4a },
    labelBPZ: { desktop: 'label-bpz.jpg', color: true, repeat: true, fallback: 0xee414d },
  },
  canvas: {},
  // t633u pins: estimated phone texture memory of all keys <= 40 MB; the phone top photo <= 200000 bytes. No total-bytes cap
  // existed for the guitar, so phoneTotalBytes is null (not checked) rather than an invented number.
  budget: { phoneTotalBytes: null, phoneTexMB: 40 },
};
