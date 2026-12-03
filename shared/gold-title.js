/*
 * shared/gold-title.js (t704u, preview only). The gold "Zuniga Mission" title as a pop-in 3D insert on the ZP notebook.
 * ONE file owns: the enable flag, the text, the gold material values, the size and the position (GOLD_TITLE below), the font
 * (assets/fonts/zuniga-mission-v3.typeface.json: the same Zuniga Mission family, glyphs converted from the woff2), the build and
 * the mount / unmount pair. THREE is passed in by the caller (zp-scene.js re-exports it); lights are the page's shared/stage.js
 * setup (nothing added here). Owner of the title's THREE.Mesh + TextGeometry, listed in shared/models.js (id 'gold-title').
 *
 * POP IN / OUT (zuniga-philosophy/zp-landing.js has ONE line that calls mount):
 *   - pop OUT: set GOLD_TITLE.enabled = false here (mount() then adds nothing), or delete the one mount line in zp-landing.js.
 *   - pop IN: GOLD_TITLE.enabled = true.
 * mount(THREE, pad) parents the title to pad.group (rides the pad's pose, scale, visibility and orbit) and pushes its material
 * into pad.mats, so the pad's entrance fade (zp-landing.js setOp) fades it with the pad. unmount(handle) removes the mesh, disposes
 * its geometry + material, takes the material back out of pad.mats, and leaves the pad as it was.
 * Failure domain: the font load is capped (timeoutMs); a failed load rejects into the caller's catch and the pad stays plain.
 */
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';

export const GOLD_TITLE = Object.freeze({
  enabled: true,                                 // THE flag: false = mount() is a no-op
  text: 'Zuniga Mission',                        // extruded text: exactly this (casing, one space, no punctuation)
  font: new URL('../assets/fonts/zuniga-mission-v3.typeface.json', import.meta.url).href,
  color: 0xd4af37,                               // gold
  metalness: 1,                                  // high metalness: the page's existing key light + environment read it as gold
  roughness: 0.28,                               // moderate-low roughness (a polished metal, not a mirror)
  widthIn: 6.0,                                  // title width in pad inches (the sheet is 8.5 in wide)
  depthIn: 0.035,                                // extrusion depth in pad inches (proud of the paper)
  centerFromTopIn: 8.4,                          // vertical centre, inches down from the top edge of the sheet (below the printed PHILOSOPHY)
  gapIn: 0.012,                                  // lift off the +z paper face, in pad inches (no z-fighting)
  curveSegments: 6,
  timeoutMs: 8000,                               // font load cap
});

// Font: FontLoader.load(url) -> Font (a typeface json). Rejects after timeoutMs or on a network error.
function loadFont(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('gold title font timed out')), timeoutMs);
    new FontLoader().load(url, (f) => { clearTimeout(timer); resolve(f); }, undefined, (e) => { clearTimeout(timer); reject(e || new Error('gold title font failed')); });
  });
}

// Builds the title mesh for a pad (synchronous; checks call it with a parsed font). pad = { group, mats, W, H, T, spec }.
// Size: the text is measured at size 1, then scaled so its width is GOLD_TITLE.widthIn pad inches.
export function buildGoldTitle(THREE, font, pad) {
  const G = GOLD_TITLE;
  const k = pad.W / pad.spec.width;                                  // world units per pad inch (zp-landing buildPad: W = spec.width * k)
  const probe = new TextGeometry(G.text, { font, size: 1, depth: 0, curveSegments: G.curveSegments, bevelEnabled: false });
  probe.computeBoundingBox();
  const w1 = probe.boundingBox.max.x - probe.boundingBox.min.x;
  probe.dispose();
  const geo = new TextGeometry(G.text, { font, size: (G.widthIn * k) / w1, depth: G.depthIn * k, curveSegments: G.curveSegments, bevelEnabled: false });
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -bb.min.z);   // centred on x / y, front face at z = 0
  const mat = new THREE.MeshStandardMaterial({ color: G.color, metalness: G.metalness, roughness: G.roughness, transparent: true, opacity: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'gold-title';
  mesh.userData.text = G.text;                                        // read by the t704u proof (the text the mesh was built from)
  mesh.position.set(0, pad.H / 2 - G.centerFromTopIn * k, pad.T / 2 + G.gapIn * k);
  return { mesh, mat, geo };
}

// mount(THREE, pad, opts?) -> Promise<handle | null>. null = GOLD_TITLE.enabled is false (nothing added).
// opts.font: an already parsed Font (checks / proofs only; the page passes nothing and the font loads from GOLD_TITLE.font).
export async function mount(THREE, pad, opts) {
  if (!GOLD_TITLE.enabled) return null;
  if (!pad || !pad.group || !Array.isArray(pad.mats)) throw new Error('gold title: pad must be { group, mats, W, H, T, spec }');
  const font = (opts && opts.font) || await loadFont(GOLD_TITLE.font, GOLD_TITLE.timeoutMs);
  const { mesh, mat, geo } = buildGoldTitle(THREE, font, pad);
  pad.group.add(mesh);
  pad.mats.push(mat);
  return { pad, mesh, mat, geo, gone: false };
}

// unmount(handle) -> true if something was removed. Leaves the pad exactly as before mount.
export function unmount(handle) {
  if (!handle || handle.gone) return false;
  handle.gone = true;
  handle.pad.group.remove(handle.mesh);
  const i = handle.pad.mats.indexOf(handle.mat);
  if (i >= 0) handle.pad.mats.splice(i, 1);
  handle.geo.dispose();
  handle.mat.dispose();
  return true;
}
