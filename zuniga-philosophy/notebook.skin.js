// zuniga-philosophy/notebook.skin.js (t640u step 12): skin manifest of the ZP notebook (yellow legal pad), read via shared/skin.js
// like models/guitar.skin.js, amp13/amp.skin.js and photo-tv/panel.skin.js. Data only. The notebook loads no image files (every
// texture is drawn in code by zp-landing.js buildPad), so `textures` is empty and only the paper canvas width lives here.
// Tier = the ZP page's own `mobile` flag (touch OR small screen: Decision 9 is NOT applied, a touch laptop still gets the phone size).
export default {
  id: 'notebook',
  base: '',
  textures: {},
  canvas: {
    paper: { desktop: 1536, phone: 1024 },   // paper face CanvasTexture width (px); height follows the pad aspect
  },
  budget: { phoneTotalBytes: 0, phoneTexMB: 8 },   // read by checks only. No files (0 bytes); paper canvas 1024 x 1416 RGBA = 5.8 MB level-0, ~7.7 MB with mips
};
