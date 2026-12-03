// shared/gold-title.skin.js (t704u): skin manifest of the gold title (MODELS id 'gold-title'), read via shared/skin.js like
// zuniga-philosophy/notebook.skin.js. Data only. No image files and no canvas (the title is extruded geometry from the shared
// typeface), so textures and canvas are empty. Its values (colour, metalness, roughness, size, enable flag) live in GOLD_TITLE
// in shared/gold-title.js, one value one file. t711u: still no files; the contact-shadow alpha is a small DataTexture computed in
// gold-title.js (no image, no canvas), and the reflection environment is a RoomEnvironment PMREM built at mount.
export default {
  id: 'gold-title',
  base: '',
  textures: {},
  canvas: {},
  budget: { phoneTotalBytes: 0, phoneTexMB: 0 },   // read by checks only: no files, no textures
};
