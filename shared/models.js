// shared/models.js: the list of 3D models on the site (t640u module plan, step 3).
// Data-only list read by the Node checks (checks/t640u-module-boundaries.mjs). It does NOT drive booting;
// no site file imports it. The skin manifests named here exist since step 7 (read via shared/skin.js). Append-only (add or retire, never change meaning).
export const MODELS = Object.freeze([
  Object.freeze({ id: 'guitar', page: '/', owner: 'index.html', skin: 'models/guitar.skin.js', motion: 'GUITAR_ORBIT', layoutKey: 'guitar' }),        // skin: step 7 (loadSkin)
  Object.freeze({ id: 'amp', page: '/', owner: 'amp13/amp.js', skin: 'amp13/amp.skin.js', motion: 'amp-driver', layoutKey: 'amp' }),                  // skin: step 7 (loadSkin)
  Object.freeze({ id: 'photo-panel', page: '/', owner: 'photo-tv/photo-tv.js', skin: 'photo-tv/panel.skin.js', motion: 'none', layoutKey: 'panel' }), // skin: step 7, photo-tv.js reads it via canvasSize
  Object.freeze({ id: 'notebook', page: '/zuniga-philosophy/', owner: 'zuniga-philosophy/zp-landing.js', skin: 'zuniga-philosophy/notebook.skin.js', motion: 'GUITAR_ORBIT', layoutKey: 'notebook' }), // step 12: ZP; zp-landing.js reads the paper size via canvasSize; zp-orbit.js = createOrbit(GUITAR_ORBIT)
  Object.freeze({ id: 'gold-title', page: '/zuniga-philosophy/', owner: 'shared/gold-title.js', skin: 'shared/gold-title.skin.js', motion: 'parent: notebook', layoutKey: 'gold-title' }), // t704u insert, t710u: the notebook's ZUNIGA / PHILOSOPHY title (words = zp-fit.js PAD_TITLE) as 3D gold (THREE.Mesh + TextGeometry); parented to the notebook pad.group, so it follows the notebook's motion
]);
