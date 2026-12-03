/*
 * shared/gold-title.js (t704u pop-in insert, reworked t710u/t711u, preview only). The notebook's ZUNIGA / PHILOSOPHY title as
 * solid 3D gold, in place of the flat printed ink. The typeface is the Zuniga Mission family (never rendered as words).
 * ONE file owns the gold LOOK: the enable flag, the material (colour, metalness, roughness, clearcoat, specular), the extrusion and
 * bevel, the reflection environment (RoomEnvironment + PMREM, on the gold material only) and its slow sweep, and the contact
 * shadow (GOLD_TITLE below), plus the build and the mount / unmount pair. Owner of the title meshes in shared/models.js ('gold-title').
 * The WORDS and LAYOUT are NOT here: they are PAD_TITLE in zuniga-philosophy/zp-fit.js (main, sub, mainWidthFrac, subScale,
 * mainBaselineIn, subGapEm), passed in by the caller as opts.layout, and placed with the same maths as zp-font.js drawPadTitle so
 * the gold sits exactly where the printed title was.
 *
 * POP IN / OUT (zuniga-philosophy/zp-landing.js has ONE line that calls mount and gates the printed ink on shouldPrintInk):
 *   - pop OUT: set GOLD_TITLE.enabled = false here: mount() adds nothing, shouldPrintInk() is true, the page prints the flat ink
 *     title exactly as before t704u. (Deleting the one mount line in zp-landing.js also restores the ink.)
 *   - pop IN: GOLD_TITLE.enabled = true: the gold is mounted and the ink is skipped. If the mount fails (font, addon or WebGL
 *     error) the page gets null and prints the ink, so the title is never missing.
 * mount(THREE, pad, { layout, renderer, reduced }) parents a group to pad.group (rides the pad's pose, scale, visibility and orbit)
 * and pushes its materials into pad.mats (the pad's entrance fade). unmount(handle) removes and disposes everything it added.
 * Global lights and scene.environment (shared/stage.js) are not touched: the gold's own envMap is set on its material only.
 */
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SITE_GOLD } from './site-gold.js';     // t721u: the gold value moved (unchanged) to its own pure module, read by the ZP chat page too

export const GOLD_TITLE = Object.freeze({
  enabled: true,                                 // THE flag: false = mount() is a no-op and the printed ink title shows
  font: new URL('../assets/fonts/zuniga-mission-v3.typeface.json', import.meta.url).href,   // Zuniga Mission typeface (glyphs only)
  // material: polished solid gold with a lacquer clearcoat
  color: SITE_GOLD,                              // warm rich gold (metal F0); value lives in shared/site-gold.js
  metalness: 1,
  roughness: 0.14,                               // polished (t704u was 0.28 and read dull)
  clearcoat: 1,
  clearcoatRoughness: 0.06,
  specularIntensity: 1,
  envMapIntensity: 1.8,                          // reflections strong enough to read in a still frame
  // extrusion + rounded bevel, in ems of each line (so PHILOSOPHY is the same solid shape, smaller)
  depthEm: 0.16,                                 // chunky, not paper-thin
  bevelThicknessEm: 0.045,
  bevelSizeEm: 0.022,                            // bevel grows inward (bevelOffset = -bevelSize): the outline stays the printed size
  bevelSegments: 5,
  curveSegments: 10,
  gapIn: 0.01,                                   // lift off the paper, pad inches (no z-fighting)
  // reflection environment (gold material only) and its slow gleam sweep
  envSigma: 0.02,                                // PMREM blur of the RoomEnvironment
  envWalls: 0.12,                                // room walls (lit surfaces) scaled by this: a darker studio for contrast
  envLights: 0.25,                               // room softboxes (emissive) scaled by this: hot enough to gleam, not so hot they clip to white
  envYaw: 0.9,                                   // resting yaw of the environment (rad); the sweep swings softbox glints across the letters
  envPitch: -0.35,
  sweepRad: 0.55,                                // sweep amplitude (rad); reduced motion: no sweep, resting yaw only
  sweepPeriodS: 7,
  // soft contact shadow on the paper under each line
  shadowColor: 0x2a1604,
  shadowAlpha: 0.7,                              // peak alpha baked in the texture (the pad fade sets material opacity 0..1)
  shadowSpreadEm: 0.2,                           // how far the soft edge reaches past the letters, in ems
  shadowDropEm: 0.06,                            // shifted down (key light is above)
  timeoutMs: 8000,                               // font load cap
});

// Font: FontLoader.load(url) -> Font (a typeface json). Rejects after timeoutMs or on a network error.
function loadFont(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('gold title font timed out')), timeoutMs);
    new FontLoader().load(url, (f) => { clearTimeout(timer); resolve(f); }, undefined, (e) => { clearTimeout(timer); reject(e || new Error('gold title font failed')); });
  });
}

// true = the page must print the flat ink title. handle: what mount() resolved to (null = disabled or the mount failed);
// called with no argument it answers from the flag alone.
export function shouldPrintInk(handle) {
  return !GOLD_TITLE.enabled || handle === null;
}

// Layout in pad inches, the same maths as zp-font.js drawPadTitle (canvas px -> inches): the main line's ADVANCE width is
// mainWidthFrac of the sheet, sub em = main em * subScale, main baseline mainBaselineIn from the sheet top, sub baseline =
// main baseline + subGapEm * main em + capEm * sub em (capEm = the Z glyph's top, as actualBoundingBoxAscent of 'Z').
export function titleLayout(font, layout, sheetWidthIn) {
  const d = font.data, res = d.resolution;
  const advEm = (s) => [...s].reduce((n, c) => { const g = d.glyphs[c]; if (!g) throw new Error('gold title: no glyph ' + JSON.stringify(c)); return n + g.ha / res; }, 0);
  let capEm = 0;
  for (const sh of font.generateShapes('Z', 1)) for (const p of sh.getPoints()) capEm = Math.max(capEm, p.y);
  const mainEm = (layout.mainWidthFrac * sheetWidthIn) / advEm(layout.main);
  const subEm = mainEm * layout.subScale;
  const mainBase = layout.mainBaselineIn;
  const subBase = mainBase + layout.subGapEm * mainEm + capEm * subEm;
  return {
    capEm,
    lines: [
      { key: 'main', text: layout.main, emIn: mainEm, baseIn: mainBase, advIn: advEm(layout.main) * mainEm },
      { key: 'sub', text: layout.sub, emIn: subEm, baseIn: subBase, advIn: advEm(layout.sub) * subEm },
    ],
  };
}

// soft rounded-rect alpha (no DOM: built in JS so Node checks can run it too)
function shadowTexture(THREE, G) {
  const w = 128, h = 32, data = new Uint8Array(w * h * 4);
  const c = new THREE.Color(G.shadowColor);
  const r = Math.round(c.r * 255), gg = Math.round(c.g * 255), b = Math.round(c.b * 255);
  const s = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = Math.min(x + 0.5, w - x - 0.5) / (h / 2), fy = Math.min(y + 0.5, h - y - 0.5) / (h / 2);   // distance to edge, in half-heights
    const a = s(0, 1, fx) * s(0, 1, fy);
    const i = (y * w + x) * 4;
    data[i] = r; data[i + 1] = gg; data[i + 2] = b; data[i + 3] = Math.round(255 * G.shadowAlpha * a);
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Builds the title for a pad (synchronous; checks call it with a parsed font). pad = { group, mats, W, H, T, spec };
// layout = PAD_TITLE (zp-fit.js). Returns { group, meshes, mats, geos, texs }.
export function buildGoldTitle(THREE, font, pad, layout) {
  const G = GOLD_TITLE;
  const k = pad.W / pad.spec.width;                                  // world units per pad inch (zp-landing buildPad: W = spec.width * k)
  const L = titleLayout(font, layout, pad.spec.width);
  const top = pad.H / 2, face = pad.T / 2;                          // sheet top edge (canvas y = 0) and the paper face
  const mat = new THREE.MeshPhysicalMaterial({
    color: G.color, metalness: G.metalness, roughness: G.roughness, clearcoat: G.clearcoat, clearcoatRoughness: G.clearcoatRoughness,
    specularIntensity: G.specularIntensity, envMapIntensity: G.envMapIntensity, transparent: true, opacity: 0,
  });
  mat.envMapRotation.set(G.envPitch, G.envYaw, 0);
  const shTex = shadowTexture(THREE, G);
  const shMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const group = new THREE.Group();
  group.name = 'gold-title';
  const meshes = [], geos = [];
  for (const ln of L.lines) {
    const size = ln.emIn * k, bs = G.bevelSizeEm * size, bt = G.bevelThicknessEm * size;
    const geo = new TextGeometry(ln.text, {
      font, size, depth: G.depthEm * size, curveSegments: G.curveSegments,
      bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelOffset: -bs, bevelSegments: G.bevelSegments,
    });
    geo.translate(-ln.advIn * k / 2, 0, bt);                         // centred on the advance (textAlign center), back face on z = 0
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'gold-title-' + ln.key;
    mesh.userData.text = ln.text;                                     // the exact string the geometry was built from (proof reads it)
    mesh.userData.layout = { emIn: ln.emIn, baseIn: ln.baseIn, advIn: ln.advIn };
    mesh.position.set(0, top - ln.baseIn * k, face + G.gapIn * k);  // y = 0 of the glyphs is the baseline
    // contact shadow: soft plane just under the line, on the paper
    const spread = G.shadowSpreadEm * size;
    const shGeo = new THREE.PlaneGeometry(ln.advIn * k + 2 * spread, L.capEm * size + 2 * spread);
    const sh = new THREE.Mesh(shGeo, shMat);
    sh.name = 'gold-title-shadow-' + ln.key;
    sh.position.set(0, top - ln.baseIn * k + (L.capEm * size) / 2 - G.shadowDropEm * size, face + G.gapIn * k * 0.5);
    sh.renderOrder = -1;
    group.add(sh, mesh);
    meshes.push(mesh);
    geos.push(geo, shGeo);
  }
  return { group, meshes, mats: [mat, shMat], geos, texs: [shTex], mat };
}

// gleam: environment yaw at time t (s). Pure, so checks can read it.
export function sweepYaw(tS) {
  const G = GOLD_TITLE;
  return G.envYaw + G.sweepRad * Math.sin((2 * Math.PI * tS) / G.sweepPeriodS);
}

// mount(THREE, pad, opts) -> Promise<handle | null>. null = GOLD_TITLE.enabled is false (nothing added; print the ink).
// opts.layout: PAD_TITLE (required). opts.renderer: the page renderer (builds the RoomEnvironment PMREM; without it the gold
// uses scene.environment). opts.reduced: no sweep. opts.font: an already parsed Font (checks / proofs only).
export async function mount(THREE, pad, opts = {}) {
  if (!GOLD_TITLE.enabled) return null;
  if (!pad || !pad.group || !Array.isArray(pad.mats) || !pad.spec) throw new Error('gold title: pad must be { group, mats, W, H, T, spec }');
  const layout = opts.layout;
  if (!layout || typeof layout.main !== 'string' || typeof layout.sub !== 'string') throw new Error('gold title: opts.layout (PAD_TITLE) required');
  const font = opts.font || await loadFont(GOLD_TITLE.font, GOLD_TITLE.timeoutMs);
  const built = buildGoldTitle(THREE, font, pad, layout);
  let env = null;
  if (opts.renderer) {
    const gen = new THREE.PMREMGenerator(opts.renderer);
    const room = new RoomEnvironment();
    // studio balance: scale the room's lit walls / boxes (MeshStandard) and its emissive softboxes (MeshBasic) -> contrasty gold
    const walls = new Set(), boxes = new Set();
    room.traverse((o) => { if (o.material) (o.material.isMeshBasicMaterial ? boxes : walls).add(o.material); });
    for (const m of walls) m.color.multiplyScalar(GOLD_TITLE.envWalls);
    for (const m of boxes) m.color.multiplyScalar(GOLD_TITLE.envLights);
    env = gen.fromScene(room, GOLD_TITLE.envSigma).texture;
    room.dispose();
    gen.dispose();
    built.mat.envMap = env;
  }
  if (!opts.reduced) {
    const t0 = performance.now();
    // opts.clock (t718u): optional seconds source for the sweep. Default = real time since mount (the landing page, unchanged).
    // shared/gold-title-scene.js passes its own clock so one frame is a pure function of its time.
    const clock = opts.clock || (() => (performance.now() - t0) / 1000);
    const gleam = () => { built.mat.envMapRotation.y = sweepYaw(clock()); };
    built.meshes[0].onBeforeRender = gleam;                           // runs only when the page renders (the page's own loop)
  }
  pad.group.add(built.group);
  pad.mats.push(...built.mats);
  return { pad, ...built, env, gone: false };
}

// unmount(handle) -> true if something was removed. Leaves the pad exactly as before mount.
export function unmount(handle) {
  if (!handle || handle.gone) return false;
  handle.gone = true;
  handle.pad.group.remove(handle.group);
  for (const m of handle.mats) {
    const i = handle.pad.mats.indexOf(m);
    if (i >= 0) handle.pad.mats.splice(i, 1);
    m.dispose();
  }
  for (const g of handle.geos) g.dispose();
  for (const t of handle.texs) t.dispose();
  if (handle.env) handle.env.dispose();
  return true;
}
