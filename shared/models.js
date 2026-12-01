// shared/models.js: the list of 3D models on the site (t640u module plan, step 3).
// Data-only list read by the Node checks (checks/t640u-module-boundaries.mjs). It does NOT drive booting;
// no site file imports it. The skin manifests named here arrive in step 7. Append-only (add or retire, never change meaning).
export const MODELS = Object.freeze([
  Object.freeze({ id: 'guitar', page: '/', owner: 'index.html', skin: 'models/guitar.skin.js', motion: 'GUITAR_ORBIT', layoutKey: 'guitar' }),        // skin file arrives in step 7
  Object.freeze({ id: 'amp', page: '/', owner: 'amp13/amp.js', skin: 'amp13/amp.skin.js', motion: 'amp-driver', layoutKey: 'amp' }),                  // skin file arrives in step 7
  Object.freeze({ id: 'photo-panel', page: '/', owner: 'photo-tv/photo-tv.js', skin: 'photo-tv/panel.skin.js', motion: 'none', layoutKey: 'panel' }), // skin file arrives in step 7, with photo-tv.js reading it via canvasSize
]);
