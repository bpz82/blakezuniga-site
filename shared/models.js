// shared/models.js: the list of 3D models on the site (t640u module plan, bylaw rule 2: "every 3D model is listed here").
// DATA ONLY. Read by the Node tripwire (t640u-module-boundaries.mjs) and nothing else: no site file imports it,
// it does not drive booting, and it adds no window global. APPEND-ONLY: add or retire a row, never change a row's meaning.
// Fields:
//   id        short name of the model
//   owner     the one file that builds the model's THREE meshes/geometry (the tripwire's model scan allows only owners)
//   skin      the file that holds the model's texture/image list (what it is skinned with)
//   motion    what moves it today (a file, or 'none')
//   layoutKey its key under layout.json desktop/phone
// zuniga3d.js is NOT an owner: it is a retired dead file.
export const MODELS = Object.freeze([
  // skin: the guitar's texture table is the inline `const files = {...}` in index.html (pinned), so skin names index.html itself.
  // It stays inline until the index.html pin lifts; a models/guitar.skin.js copy would be a second hand-kept file table.
  Object.freeze({ id: 'guitar', owner: 'index.html', skin: 'index.html', motion: 'index.html lookBy (orbit + walk)', layoutKey: 'guitar' }),
  // skin: amp13/amp.skin.js is the live data amp.js loads its textures from (via shared/skin.js loadSkin).
  Object.freeze({ id: 'amp', owner: 'amp13/amp.js', skin: 'amp13/amp.skin.js', motion: 'amp13/amp-walk.js', layoutKey: 'amp' }),
  // skin: photo-tv/photos.json is the real list of images the panel plays. Fixed pose (photo-tv/panel-pose.js), so motion is 'none'.
  Object.freeze({ id: 'photo-panel', owner: 'photo-tv/photo-tv.js', skin: 'photo-tv/photos.json', motion: 'none', layoutKey: 'panel' }),
]);
